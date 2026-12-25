import { describe, expect, it, test } from 'vitest';
import { filtersFrom } from '../src/report/filters';
import {
  buildWall,
  filterFindings,
  filterInCode,
  inEveryBrowser,
  onlyIn,
} from '../src/report/model';
import { createTranslate } from '../src/i18n';
import { engineNames } from '../src/report/names';
import { finding, report, screen } from './report';

const small = screen('cart', 'ta');
const large = screen('cart', 'ta', 'large');
const wide = finding('wide', [{ screen: small, severity: 'critical' }, { screen: large }], {
  class: 'overflow',
});
const english = finding('english', [{ screen: screen('home', 'hi') }], { key: 'home.title' });
const all = report([wide, english]);
const ids = (search: Parameters<typeof filtersFrom>[0]) =>
  filterFindings(all, filtersFrom(search)).map((item) => item.id);

test('findings of the source code follow the filters that make sense for them', () => {
  const code = { file: 'src/Cart.tsx', line: 4 };
  const all = report([], {}, [
    { id: 'a', class: 'concatenated', severity: 'serious', text: 'Sold by {name}', code },
    { id: 'b', class: 'concatenated', severity: 'minor', language: 'hi', text: '{n} files', code },
  ]);
  const ids = (search: Parameters<typeof filtersFrom>[0]) =>
    filterInCode(all, filtersFrom(search)).map((item) => item.id);
  expect(ids({})).toEqual(['a', 'b']);
  expect(ids({ severity: 'minor' })).toEqual(['b']);
  expect(ids({ language: 'ta' })).toEqual(['a']);
  expect(ids({ text: 'cart.tsx' })).toEqual(['a', 'b']);
  expect(ids({ text: 'sold' })).toEqual(['a']);
  expect(ids({ kind: 'overflow' })).toEqual([]);
  // They belong to no screen, so a filter for a screen leaves none.
  expect(ids({ route: 'home' })).toEqual([]);
});

describe('filterFindings', () => {
  it('combines filters, and takes several values of one filter as "or"', () => {
    expect(ids({})).toEqual(['wide', 'english']);
    expect(ids({ language: 'hi,ta' })).toEqual(['wide', 'english']);
    expect(ids({ language: 'hi', kind: 'overflow' })).toEqual([]);
    expect(ids({ route: 'home' })).toEqual(['english']);
    expect(ids({ engine: 'webkit' })).toEqual([]);
  });

  it('searches texts, keys and selectors in any case', () => {
    expect(ids({ text: ' HOME.t ' })).toEqual(['english']);
    expect(ids({ text: '.wide' })).toEqual(['wide']);
  });

  it('gives a finding the severity it has on the chosen viewport', () => {
    const [found] = filterFindings(all, filtersFrom({ viewport: 'large' }));
    expect(found).toMatchObject({ id: 'wide', severity: 'serious' });
    expect(found?.occurrences).toHaveLength(1);
    expect(ids({ viewport: 'large', severity: 'critical' })).toEqual([]);
    expect(wide.occurrences).toHaveLength(2); // The report itself stays as it is.
  });
});

describe('buildWall', () => {
  const wall = (search: Parameters<typeof filtersFrom>[0], options = {}) => {
    const filters = filtersFrom(search);
    const found = filterFindings(all, filters);
    return buildWall(all, filters, found, { worstFirst: true, ...options });
  };
  const rows = (built: ReturnType<typeof wall>) => built.rows.map((row) => row.route.id);

  it('puts the source language first and the worst screens on top', () => {
    expect(wall({}).languages).toEqual(['en', 'hi', 'ta']);
    expect(rows(wall({}))).toEqual(['cart', 'home']);
    expect(rows(wall({}, { worstFirst: false }))).toEqual(['home', 'cart']);
    expect(wall({ language: 'ta' }).languages).toEqual(['en', 'ta']);
  });

  it('shows the picture of the chosen viewport', () => {
    expect(wall({}).rows[0]?.cells[2]?.screen?.id).toBe(small.id);
    expect(wall({ viewport: 'large' }).rows[0]?.cells[2]?.screen?.id).toBe(large.id);
  });

  it('leaves out rows without a match, and marks the cells that have none', () => {
    const { rows: found } = wall({ severity: 'critical' });
    expect(found.map((row) => row.route.id)).toEqual(['cart']);
    expect(found[0]?.cells.map((cell) => cell.matches)).toEqual([false, false, true]);
  });

  it('keeps screens that show the text even when nothing is wrong there', () => {
    const { rows: found } = wall({ text: 'english' }, { withText: new Set(['cart/hi']) });
    expect(found.map((row) => row.route.id)).toEqual(['home', 'cart']);
    expect(found[1]?.cells.map((cell) => cell.matches)).toEqual([false, true, false]);
  });
});

test('knows which findings are not in every browser', () => {
  const [chromium, firefox, webkit] = ['chromium', 'firefox', 'webkit'].map((engine) => ({
    ...screen('home', 'ta'),
    ...{ id: `home--ta--${engine}`, engine: engine as 'chromium' },
  }));
  const other = screen('home', 'ta', 'large');
  const all = [chromium!, firefox!, webkit!];
  const everywhere = finding(
    'a',
    all.map((item) => ({ screen: item })),
  );
  const some = finding('b', [{ screen: firefox! }, { screen: webkit! }, { screen: other }]);
  const elsewhere = finding('c', [{ screen: other }]);
  const known = report([everywhere, some, elsewhere], { screens: [...all, other] });
  expect(inEveryBrowser(known, firefox!)).toEqual(all);
  expect(onlyIn(everywhere, all)).toBeUndefined();
  expect(onlyIn(some, all)).toEqual(['firefox', 'webkit']);
  // Another size says nothing about browsers.
  expect(onlyIn(elsewhere, all)).toBeUndefined();
  // A screen that failed says nothing either.
  const failed = { ...chromium!, status: 'failed' as const };
  expect(onlyIn(some, [failed, firefox!, webkit!])).toBeUndefined();
  expect(engineNames(createTranslate('en'), ['firefox', 'webkit'])).toBe('Firefox and WebKit');
});
