import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = 'apps/viewer/src';
const tokens = readFileSync(join(src, 'design/tokens.css'), 'utf8');
const pairs = new Map(
  [...tokens.matchAll(/--([\w-]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/g)].map((m) => [
    m[1]!,
    [m[2]!, m[3]!] as const,
  ]),
);

/** Contrast ratio from WCAG 2.2. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_PAIRS: [text: string, background: string][] = [
  ...['bg', 'bg-raised', 'bg-sunken', 'bg-hover', 'bg-active'].flatMap((bg): [string, string][] => [
    ['text', bg],
    ['text-muted', bg],
  ]),
  ...['bg', 'bg-raised', 'accent-soft'].map((bg): [string, string] => ['accent', bg]),
  ['text', 'accent-soft'],
  ['text-inverse', 'bg-inverse'],
  ['on-accent', 'accent'],
  ['on-accent', 'accent-hover'],
  ...['critical', 'serious', 'minor', 'good'].flatMap((tone): [string, string][] => [
    [tone, `${tone}-soft`],
    [tone, 'bg-raised'],
    ['on-severity', tone],
  ]),
];

describe('design tokens', () => {
  it.each(TEXT_PAIRS)('%s on %s passes AA in both themes', (text, background) => {
    for (const theme of [0, 1] as const) {
      expect(contrast(pairs.get(text)![theme], pairs.get(background)![theme])).toBeGreaterThan(4.5);
    }
  });

  it('control borders and focus rings reach 3:1', () => {
    for (const theme of [0, 1] as const) {
      for (const name of ['line-strong', 'focus']) {
        expect(contrast(pairs.get(name)![theme], pairs.get('bg-raised')![theme])).toBeGreaterThan(
          3,
        );
      }
    }
  });

  const css = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.css') && !file.startsWith('design'),
  );
  it.each(css)('%s uses tokens only', (file) => {
    const raw = readFileSync(join(src, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@(media|container)[^{]*/g, '')
      .match(/#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(|\b\d*\.?\d+(px|rem|ms|s)\b/gi);
    expect(raw).toBeNull();
  });
});
