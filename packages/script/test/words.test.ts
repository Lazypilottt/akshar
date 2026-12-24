import { expect, test } from 'vitest';
import { scriptOf, scriptsOf, words } from '../src';

const split = (text: string) => words(text).map(({ text, script }) => [text, script]);

test('knows the script of a character', () => {
  expect([...'aकকਕકକகకಕകک1।'].map((char) => scriptOf(char.codePointAt(0)!))).toEqual([
    ...['Latn', 'Deva', 'Beng', 'Guru', 'Gujr', 'Orya', 'Taml', 'Telu', 'Knda', 'Mlym', 'Arab'],
    ...['Zyyy', 'Zyyy'],
  ]);
  expect(scriptsOf('।'.codePointAt(0)!)).toEqual(expect.arrayContaining(['Deva', 'Beng', 'Orya']));
  expect(scriptOf(0x10ffff)).toBe('Zzzz');
});

test('splits text into words of one script', () => {
  expect(split('UPI से भुगतान करें।')).toEqual([
    ['UPI', 'Latn'],
    ['से', 'Deva'],
    ['भुगतान', 'Deva'],
    ['करें', 'Deva'],
  ]);
  expect(split('कार्टCart')).toEqual([
    ['कार्ट', 'Deva'],
    ['Cart', 'Latn'],
  ]);
});

test('joiners and marks stay in their word, and offsets are right', () => {
  const text = 'ക്\u200dഷ र\u200dय a\u0301b';
  expect(split(text)).toEqual([
    ['ക്\u200dഷ', 'Mlym'],
    ['र\u200dय', 'Deva'],
    ['a\u0301b', 'Latn'],
  ]);
  for (const word of words(text)) expect(text.slice(word.start, word.end)).toBe(word.text);
});
