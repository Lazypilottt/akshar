import { expect, test } from 'vitest';
import { blocksOf, fillIn, sameBlocks, valuesOn, withoutBlocks } from '../src/message';

const PLURAL = '{n, plural, one {{n} चीज़} other {{n} चीज़ें}}';

test('finds placeholders and whole plural rules', () => {
  const sources = (message: string) => blocksOf(message).map((block) => block.source);
  expect(sources(`${PLURAL} {store} में`)).toEqual([PLURAL, '{store}']);
  expect(sources('{{name}} का ऑर्डर')).toEqual(['{{name}}']);
  expect(sources('%1$s में %(count)s और %{left}, 50% छूट')).toEqual(['%1$s', '%(count)s', '%{left}']);
  expect(sources('कार्ट')).toEqual([]);
  expect(withoutBlocks('{name} का ऑर्डर')).toBe('  का ऑर्डर');
});

test('reads from the screen what stands in the placeholders', () => {
  expect(valuesOn('आदित्य का ऑर्डर', '{name} का ऑर्डर')).toEqual(['आदित्य']);
  expect(valuesOn('३ चीज़ें दुकान में', `${PLURAL} {store} में`)).toEqual(['३', 'चीज़ें दुकान']);
  expect(valuesOn('कार्ट\nमें जोड़ें', 'कार्ट में जोड़ें')).toEqual([]);
  expect(valuesOn('कुछ और', '{name} का ऑर्डर')).toBeUndefined();
});

test('puts the same words into a shorter text, in any order', () => {
  const from = '{name} ने {date} को ऑर्डर किया';
  expect(fillIn('{date}: {name}', from, ['आदित्य', '५ मई'])).toBe('५ मई: आदित्य');
  expect(sameBlocks('{date}: {name}', from)).toBe(true);
  expect(sameBlocks('{date}', from)).toBe(false);
  expect(sameBlocks('{date}: {name} {name}', from)).toBe(false);
});
