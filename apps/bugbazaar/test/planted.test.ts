import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { LANGUAGES } from '@akshar/script';
import type { Plant } from '../src/plants/types';

const app = join(import.meta.dirname, '..');
const { plants, clean } = parse(readFileSync(join(app, 'planted.yaml'), 'utf8')) as {
  plants: Plant[];
  clean: Record<string, string[]>;
};
const messages = (lang: string) =>
  JSON.parse(readFileSync(join(app, `src/messages/${lang}.json`), 'utf8')) as Record<
    string,
    string
  >;
const english = messages('en');
const codes = LANGUAGES.map((language) => language.code);
const keyOf = (plant: Plant) => /^\[data-i18n="(.+)"\]$/.exec(plant.selector)![1]!;
const ROUTES = [
  '/',
  '/search',
  '/search/none',
  '/product',
  '/cart',
  '/cart/empty',
  '/checkout',
  '/done',
  '/profile',
  '/orders',
  '/order',
  '/settings',
];

describe('the registry of planted bugs', () => {
  test('has one bug of each class in each language, 120 in all', () => {
    expect(plants).toHaveLength(120);
    const places = plants.map((plant) => `${plant.language}-${plant.class}`);
    const wanted = codes.flatMap((code) =>
      Array.from({ length: 10 }, (_, i) => `${code}-${i + 1}`),
    );
    expect(places.toSorted()).toEqual(wanted.toSorted());
    for (const plant of plants) {
      expect(plant.id).toBe(`${plant.language}-${String(plant.class).padStart(2, '0')}`);
    }
  });

  test('never puts two bugs in the same place', () => {
    const places = plants.map((plant) => `${plant.language} ${plant.route} ${plant.selector}`);
    expect(new Set(places).size).toBe(places.length);
  });

  test('lists 60 clean screens, and those have no bug', () => {
    expect(Object.values(clean).flat()).toHaveLength(60);
    for (const code of codes) {
      const broken = new Set(plants.filter((p) => p.language === code).map((p) => p.route));
      expect(clean[code]).toEqual(ROUTES.filter((route) => !broken.has(route)));
    }
  });

  test('describes every bug, and names texts that exist', () => {
    for (const plant of plants) {
      expect(ROUTES).toContain(plant.route);
      expect(plant.description).toMatch(/^["A-Z].{20,}\.$/);
      const key = keyOf(plant);
      if (!key.startsWith('price.') && !key.endsWith('Value'))
        expect(english).toHaveProperty([key]);
    }
  });

  test('cuts and wraps inside a syllable, not between two', () => {
    for (const plant of plants) {
      if (plant.how.mechanism !== 'slice' && plant.how.mechanism !== 'hard-wrap') continue;
      const translated = messages(plant.language);
      const text = translated[keyOf(plant)]!.replace(
        '{house}',
        plant.language === 'mr' ? '१२' : '12',
      )
        .replace('{amount}', '₹499')
        .replace('{seller}', translated['product.sellerName']!);
      for (const at of [plant.how.at].flat()) {
        // After a virama, before a dependent sign, or between two joined Arabic letters.
        const place = `${text.slice(0, at)}|${text.slice(at)}`;
        expect(place, plant.id).toMatch(
          /[\u094d\u09cd\u0a4d\u0acd\u0b4d\u0bcd\u0c4d\u0ccd\u0d4d]\||\|\p{M}|[\u0626-\u064a\u06cc]\|[\u0621-\u06d3]/u,
        );
      }
    }
  });
});

describe('the translations', () => {
  const placeholders = (text: string) => [...text.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]).sort();
  test.each(codes)('%s has every message, with the same placeholders', (code) => {
    const translated = messages(code);
    for (const [key, text] of Object.entries(english)) {
      if (key.startsWith('frag.')) continue;
      expect(translated, key).toHaveProperty([key]);
      expect(new Set(placeholders(translated[key]!)), key).toEqual(new Set(placeholders(text)));
    }
    for (const key of Object.keys(translated)) expect(english).toHaveProperty([key]);
  });

  test('say whether a native reader has checked them', () => {
    const reviews = JSON.parse(readFileSync(join(app, 'src/messages/reviews.json'), 'utf8')) as {
      languages: Record<string, unknown>;
    };
    expect(Object.keys(reviews.languages ?? reviews).toSorted()).toEqual(
      expect.arrayContaining(codes.toSorted()),
    );
  });
});
