/**
 * Downloads the pinned datasets into data/cache and checks each one against
 * data/manifest.json.
 *
 *   pnpm fetch-data            download what is missing, fail on any hash mismatch
 *   pnpm fetch-data --update   record new hashes after changing scripts/sources.ts
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES, VERSIONS, type Source } from './sources';

interface Entry extends Source {
  sha256: string;
  bytes: number;
}
interface Manifest {
  versions: Record<string, string>;
  files: Entry[];
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = join(root, 'data/cache');
const manifestPath = join(root, 'data/manifest.json');
const update = process.argv.includes('--update');
const CONCURRENCY = 8;

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

async function download(url: string): Promise<Uint8Array> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (response.status === 404) throw new Error(`${url} does not exist (404)`);
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      if (String(error).includes('404')) break;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
  throw lastError;
}

const manifest: Manifest | undefined = await readFile(manifestPath, 'utf8').then(
  (text) => JSON.parse(text) as Manifest,
  () => undefined,
);
const pinned = new Map(manifest?.files.map((file) => [file.path, file]));

async function handle(source: Source): Promise<{ entry: Entry; fetched: boolean }> {
  const target = join(cache, source.path);
  const pin = pinned.get(source.path);
  const unchanged = pin?.url === source.url;
  const existing = await readFile(target).catch(() => undefined);
  if (existing && pin && unchanged && sha256(existing) === pin.sha256) {
    return { entry: { ...source, sha256: pin.sha256, bytes: pin.bytes }, fetched: false };
  }
  if (!update && !(pin && unchanged)) {
    throw new Error(`${source.path} is not pinned. Run "pnpm fetch-data --update" and review.`);
  }
  const data = await download(source.url);
  const hash = sha256(data);
  if (!update && hash !== pin?.sha256) {
    throw new Error(`${source.path}: expected ${pin?.sha256}, got ${hash} from ${source.url}`);
  }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  return { entry: { ...source, sha256: hash, bytes: data.byteLength }, fetched: true };
}

const queue = SOURCES.map((source, index) => ({ source, index }));
const entries: Entry[] = [];
const problems: string[] = [];
let fetched = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        const result = await handle(job.source);
        entries[job.index] = result.entry;
        if (result.fetched) fetched++;
      } catch (error) {
        problems.push(error instanceof Error ? error.message : String(error));
      }
    }
  }),
);

if (problems.length > 0) {
  console.error(`${problems.length} of ${SOURCES.length} files failed:\n${problems.join('\n')}`);
  process.exit(1);
}
if (update) {
  const next: Manifest = { versions: { ...VERSIONS }, files: entries };
  await writeFile(manifestPath, `${JSON.stringify(next, null, 2)}\n`);
}
console.log(`${SOURCES.length} files verified, ${fetched} downloaded.`);
