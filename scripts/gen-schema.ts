/**
 * Writes the JSON Schema files of the artifact format, and the list of Noto fonts that Akshar
 * downloads when they are missing.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import * as schema from '@akshar/capture';
import { emit, root } from './lib';

for (const name of [
  'run',
  'capture',
  'findings',
  'shaping',
  'code',
  'fixes',
  'patch',
  'baseline',
  'comparison',
] as const) {
  emit(
    `packages/capture/schema/${name}.schema.json`,
    `${JSON.stringify({ title: `Akshar ${name}`, ...z.toJSONSchema(schema[name]) }, null, 2)}\n`,
  );
}

const manifest = JSON.parse(readFileSync(join(root, 'data/manifest.json'), 'utf8')) as {
  files: { path: string; url: string; sha256: string }[];
};
const fonts = manifest.files
  .filter(({ path }) => path.startsWith('fonts/'))
  .map(({ path, url, sha256 }) => ({ file: path.slice('fonts/'.length), url, sha256 }));
emit('packages/capture/src/generated/noto.json', `${JSON.stringify(fonts, null, 2)}\n`);
