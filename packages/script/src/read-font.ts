import { createRequire } from 'node:module';
import { Font } from './shape';

// Its type file describes no module, so it cannot be imported.
const { convert } = createRequire(import.meta.url)('fontverter') as {
  convert: (data: Buffer, to: 'sfnt') => Promise<Buffer>;
};

let decoding: Promise<unknown> = Promise.resolve();

/** Reads a font file in any format that browsers load: WOFF2, WOFF, TrueType or OpenType. */
export async function readFont(data: Uint8Array, weight?: number): Promise<Font> {
  const signature = String.fromCharCode(...data.subarray(0, 4));
  if (!signature.startsWith('wOF')) return new Font(data, weight);
  // One at a time: the decoder returns a view of its memory, which the next font overwrites.
  const plain = decoding.then(() =>
    convert(Buffer.from(data.buffer, data.byteOffset, data.byteLength), 'sfnt'),
  );
  decoding = plain.catch(() => undefined);
  return new Font(await plain, weight);
}
