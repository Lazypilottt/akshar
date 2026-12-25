import { readFile } from 'node:fs/promises';
import { readFont } from '@akshar/script/read-font';
import { textWidth } from '@akshar/script/shape';

const fonts = await Promise.all(
  ['NotoSans-Regular.ttf', 'NotoSansTamil-Regular.ttf'].map(async (file) =>
    readFont(await readFile(file)),
  ),
);

// The width in pixels at a font size of 16 px. It is undefined when no font has the letters.
const pixels = (text: string, language: string) => textWidth(text, fonts, language)! * 16;

console.log(Math.round(pixels('Sign out', 'en')));
console.log(Math.round(pixels('வெளியேறு', 'ta')));
