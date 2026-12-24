import { expect, it } from 'vitest';
import { createTranslate } from '../src/i18n';
import { en } from '../src/i18n/en';

it('fills in parameters, formats numbers and picks plurals', () => {
  const catalog = {
    ...en,
    close: 'Close {name}',
    'nav.wall': { one: '{n} finding', other: '{n} findings' },
  };
  const t = createTranslate('en', catalog);
  expect(t('close', { name: 'the sheet' })).toBe('Close the sheet');
  expect(t('nav.wall', { n: 1 })).toBe('1 finding');
  expect(t('nav.wall', { n: 1234 })).toBe('1,234 findings');
});
