import { readFile } from 'node:fs/promises';
import { readFont } from '@akshar/script/read-font';

const font = await readFont(await readFile('NotoSansDevanagari-Regular.ttf'));

console.log(font.has('क'.codePointAt(0)!), font.has('க'.codePointAt(0)!));
console.log(font.joins('Deva'), font.joins('Taml'));

// क, the virama, ष and ि are four characters, and two glyphs.
const glyphs = font.shape('क्षि', { script: 'Deva', language: 'hi' });
console.log(glyphs.map(({ id, x, advance }) => ({ id, x, advance })));

// How far the conjunct reaches from the baseline, in font sizes.
const { top, bottom } = font.ink(glyphs[1]!.id)!;
console.log({ top, bottom });
