import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test, vi } from 'vitest';
import { NoAnswer, type ShortenTask } from '@akshar/capture';
import { claude } from '../src';

/**
 * The real API needs a key and costs money, so a small server on this machine takes its place.
 * It shows that requests and answers have the right form. It says nothing about the quality.
 */
interface Request {
  path: string;
  headers: IncomingHttpHeaders;
  body: Record<string, unknown> & { messages: { content: string }[] };
}
const servers: { close: () => void }[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  servers.splice(0).forEach((server) => server.close());
});

async function standIn(answer: (request: Request) => { status?: number; body: object }) {
  const requests: Request[] = [];
  const server = createServer((incoming, outgoing) => {
    const parts: Buffer[] = [];
    incoming.on('data', (part: Buffer) => parts.push(part));
    incoming.on('end', () => {
      const body = JSON.parse(Buffer.concat(parts).toString()) as Request['body'];
      const request = { path: incoming.url ?? '', headers: incoming.headers, body };
      requests.push(request);
      const { status = 200, body: reply } = answer(request);
      outgoing.writeHead(status, { 'content-type': 'application/json' });
      outgoing.end(JSON.stringify(reply));
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  vi.stubEnv('ANTHROPIC_BASE_URL', `http://127.0.0.1:${port}`);
  vi.stubEnv('ANTHROPIC_API_KEY', 'test');
  return requests;
}
const says = (value: unknown, stop = 'end_turn') => ({
  body: {
    ...{ id: 'msg_1', type: 'message', role: 'assistant', model: 'some-model' },
    content: [
      { type: 'thinking', thinking: '', signature: 'x' },
      { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) },
    ],
    ...{ stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } },
  },
});

const HINDI = { code: 'hi', name: 'Hindi' } as ShortenTask['from'];
const ENGLISH = { code: 'en', name: 'English' } as ShortenTask['from'];
const TASK: ShortenTask = {
  ...{ from: ENGLISH, to: HINDI, source: 'Sign out', current: 'साइन आउट करें' },
  ...{ screen: 'Profile', role: 'button', length: { now: 9, most: 6 }, glossary: {}, tooLong: [] },
};

test('asks for shorter texts with the task as data', async () => {
  const requests = await standIn(() => says({ suggestions: ['लॉग आउट', 'साइन आउट'] }));
  const provider = await claude('some-model');
  expect(provider).toMatchObject({ name: 'Claude', model: 'some-model' });
  expect(await provider.shorten(TASK)).toEqual(['लॉग आउट', 'साइन आउट']);
  const [{ path, headers, body }] = requests as [Request];
  expect(path).toMatch(/^\/v1\/messages/);
  expect(headers.authorization ?? headers['x-api-key']).toMatch(/^(Bearer )?test$/);
  expect(headers['anthropic-beta']).toContain('server-side-fallback');
  expect(JSON.parse(body.messages[0]!.content)).toEqual(TASK);
  expect(body).toMatchObject({
    model: 'some-model',
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema' } },
  });
});

test('puts answers in the order of the texts', async () => {
  await standIn(({ body }) =>
    JSON.stringify(body['output_config']).includes('meaning"')
      ? says({
          meanings: [
            { id: 1, meaning: 'close' },
            { id: 0, meaning: 'same' },
          ],
        })
      : says({
          translations: [
            { id: 1, translation: 'Leave' },
            { id: 0, translation: 'Log out' },
          ],
        }),
  );
  const provider = await claude('some-model');
  const texts = ['लॉग आउट', 'जाएँ'];
  const back = await provider.translateBack({ from: HINDI, to: ENGLISH, role: 'button', texts });
  expect(back).toEqual(['Log out', 'Leave']);
  const task = { language: ENGLISH, original: 'Sign out', role: 'button', texts: back };
  expect(await provider.compare(task)).toEqual(['same', 'close']);
  // One answer for two texts is no answer: it is not clear which text it is for.
  await expect(provider.compare({ ...task, texts: [...back, 'Exit'] })).rejects.toThrow(
    'leaves out one of the texts',
  );
});

test('an answer that was declined or cut short is no answer', async () => {
  const provider = async (answer: ReturnType<typeof says>) => {
    await standIn(() => answer);
    return (await claude('some-model')).shorten(TASK);
  };
  for (const stop of ['refusal', 'max_tokens', 'schema_enforcement_failed']) {
    const asked = provider(says('{"suggestions": ["लॉग', stop));
    await expect(asked).rejects.toThrow(NoAnswer);
    await expect(asked).rejects.toThrow(stop);
  }
  await expect(provider(says('Here you are: लॉग आउट'))).rejects.toThrow('does not have the form');
  await expect(provider(says({ suggestions: 'लॉग आउट' }))).rejects.toThrow(NoAnswer);
});

test('says what is missing when the key is wrong or not set', async () => {
  const message = 'needs a valid key in ANTHROPIC_API_KEY';
  const error = { type: 'authentication_error', message: 'invalid x-api-key' };
  await standIn(() => ({ status: 401, body: { type: 'error', error } }));
  await expect((await claude('some-model')).shorten(TASK)).rejects.toThrow(message);
  vi.stubEnv('ANTHROPIC_API_KEY', undefined);
  vi.stubEnv('ANTHROPIC_AUTH_TOKEN', undefined);
  vi.stubEnv('ANTHROPIC_CONFIG_DIR', '/nowhere');
  vi.stubEnv('HOME', '/nowhere');
  await expect((await claude('some-model')).shorten(TASK)).rejects.toThrow(message);
});
