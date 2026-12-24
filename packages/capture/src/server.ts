import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import type { ResolvedConfig } from './config';

const answers = (address: string) =>
  fetch(address, { signal: AbortSignal.timeout(3_000) }).then(
    (response) => response.status < 500,
    () => false,
  );

/** Starts the app if nothing answers yet. Returns a function that stops what was started. */
export async function startServer(config: ResolvedConfig): Promise<() => Promise<void>> {
  const address = config.storybook ?? config.baseURL;
  if (await answers(address)) return () => Promise.resolve();
  if (!config.server) {
    throw new Error(`Nothing answers at ${address}. Start the app, or set "server" in the config.`);
  }
  const { command, cwd = '.', timeout = 60_000 } = config.server;
  // Its own process group, so that stopping it also stops what the command started.
  const child = spawn(command, {
    cwd: resolve(config.folder, cwd),
    shell: true,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (data: Buffer) => (output = (output + String(data)).slice(-2000)));
  }
  const signal = (name: NodeJS.Signals | 0) => {
    try {
      process.kill(process.platform === 'win32' ? child.pid! : -child.pid!, name);
      return true;
    } catch {
      return false; // Nothing is left of it.
    }
  };
  const kill = () => void signal('SIGKILL');
  process.on('exit', kill);
  // Asks first. A server that waits for open connections would stay for ever, so after two
  // seconds it is stopped by force, with everything that it started.
  const stop = async () => {
    process.off('exit', kill);
    if (child.pid === undefined || !signal('SIGTERM')) return;
    const patience = Date.now() + 2000;
    while (signal(0) && Date.now() < patience) await new Promise((next) => setTimeout(next, 50));
    kill();
  };
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await answers(address)) return stop;
    if (child.exitCode !== null) {
      throw new Error(`"${command}" stopped with code ${child.exitCode}.\n${output}`);
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  await stop();
  throw new Error(`${address} did not answer within ${timeout / 1000} seconds.\n${output}`);
}
