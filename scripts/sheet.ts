/** Puts several images on one sheet for review: tsx scripts/sheet.ts <out.png> <columns> <image ...> */
import { basename } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

const [out, columns, ...files] = process.argv.slice(2);
if (!out || !columns || files.length === 0)
  throw new Error('Usage: sheet <out> <columns> <images>');
const perRow = Number(columns);
const width = Math.floor(1900 / perRow);
const tiles = await Promise.all(
  files.map(async (file) => {
    const { data, info } = await sharp(file)
      .resize({ width: width - 8, height: 900, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { data, height: info.height, name: basename(file) };
  }),
);
const layers: OverlayOptions[] = [];
let top = 0;
for (let i = 0; i < tiles.length; i += perRow) {
  const row = tiles.slice(i, i + perRow);
  row.forEach((tile, column) => {
    const label = `<svg width="${width}" height="18"><text x="2" y="13" font-size="12" font-family="Noto Sans, sans-serif">${tile.name}</text></svg>`;
    layers.push({ input: Buffer.from(label), left: column * width, top });
    layers.push({ input: tile.data, left: column * width, top: top + 18 });
  });
  top += Math.max(...row.map((tile) => tile.height)) + 26;
}
await sharp({ create: { width: perRow * width, height: top, channels: 3, background: '#c9c9c9' } })
  .composite(layers)
  .png()
  .toFile(out);
