import type { Findings, Fixes, Run } from '@akshar/capture/schema';
import { cellKey } from './model';

/** Reads and searches the big files of a report without blocking the page. */
export type Request = { type: 'load'; base: string } | { type: 'search'; id: number; text: string };
export type Reply =
  | { type: 'loaded'; run: Run; findings: Findings; fixes: Fixes | undefined }
  | { type: 'none' }
  | { type: 'version'; found: string }
  | { type: 'broken'; detail: string }
  | { type: 'matches'; id: number; cells: string[] };

interface Strings {
  route: string;
  language: string;
  texts: string[];
}

const reply = (message: Reply) => postMessage(message);
let base = '';
let strings: Promise<{ cell: string; text: string }[]> | undefined;

async function read<T>(file: string): Promise<T | undefined> {
  const response = await fetch(`${base}${file}`);
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`${file}: ${response.status} ${response.statusText}`);
  // Some servers answer every address with a page instead of 404.
  if (response.headers.get('content-type')?.includes('text/html')) return undefined;
  return (await response.json()) as T;
}

const readable = ({ schemaVersion }: { schemaVersion: string }) =>
  String(schemaVersion).startsWith('1.');

async function load() {
  const [run, findings, fixes] = await Promise.all([
    read<Run>('run.json'),
    read<Findings>('findings.json'),
    // Missing in reports of older versions.
    read<Fixes>('fixes.json'),
  ]);
  if (!run) return reply({ type: 'none' });
  if (!readable(run)) return reply({ type: 'version', found: String(run.schemaVersion) });
  if (!findings) return reply({ type: 'broken', detail: 'findings.json is missing.' });
  if (!readable(findings)) return reply({ type: 'version', found: findings.schemaVersion });
  reply({ type: 'loaded', run, findings, fixes });
}

/** All texts of a screen joined into one, in lower case. */
const readStrings = async () =>
  ((await read<Strings[]>('strings.json')) ?? []).map(({ route, language, texts }) => ({
    cell: cellKey(route, language),
    text: texts.join('\n').toLocaleLowerCase(),
  }));

addEventListener('message', (event: MessageEvent<Request>) => {
  const request = event.data;
  if (request.type === 'load') {
    base = request.base;
    load().catch((error: unknown) => reply({ type: 'broken', detail: String(error) }));
    return;
  }
  strings ??= readStrings();
  const { id, text } = request;
  strings.then(
    (all) => {
      const part = text.trim().toLocaleLowerCase();
      const cells = all.filter((item) => item.text.includes(part)).map((item) => item.cell);
      reply({ type: 'matches', id, cells });
    },
    () => reply({ type: 'matches', id, cells: [] }),
  );
});
