import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIGITS, LOCALES } from '../src/generated/cldr';
import { getLanguage, LANGUAGES } from '../src';

describe('language list', () => {
  it('covers 12 languages in 10 scripts', () => {
    expect(LANGUAGES).toHaveLength(12);
    expect(new Set(LANGUAGES.map((language) => language.script)).size).toBe(10);
  });

  it.each(LANGUAGES)('$name agrees with CLDR and has its fonts', (language) => {
    expect(language.digits).toBe(LOCALES[language.code]?.numberingSystem);
    expect([...(DIGITS[language.digits] ?? '')]).toHaveLength(10);
    const file = language.font.replaceAll(' ', '');
    for (const style of ['Regular', 'Bold']) {
      expect(existsSync(`data/cache/fonts/${file}-${style}.ttf`)).toBe(true);
    }
  });

  it('finds languages by tag', () => {
    expect(getLanguage('hi-IN')?.name).toBe('Hindi');
    expect(getLanguage('pa_Guru')?.script).toBe('Guru');
    expect(getLanguage('fr')).toBeUndefined();
  });
});
