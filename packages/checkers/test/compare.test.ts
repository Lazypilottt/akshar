import { expect, test } from 'vitest';
import type { Baseline, Finding, Run, Severity } from '@akshar/capture/schema';
import { groupChanges } from '../src/changes';
import { compareRuns, goneFrom, type CheckedFindings } from '../src/compare';

type Entry = Baseline['accepted'][number];
const TODAY = '2027-01-31';

const finding = (id: string, severity: Severity, ...screens: string[]) =>
  ({
    ...{ id, severity, route: 'home', language: 'hi', message: { id: 'overflow.cut', params: {} } },
    occurrences: screens.map((screen) => ({ screen })),
  }) as unknown as Finding;

function checked(
  findings: Finding[],
  { failed = [], mode = 'translations' }: { failed?: string[]; mode?: Run['mode'] } = {},
): CheckedFindings {
  const screens = ['small', 'large'].map((id) => ({
    ...{ id, route: 'home', language: 'hi' },
    status: failed.includes(id) ? 'failed' : 'ok',
  }));
  const run = { name: 'Shop', startedAt: '2027-01-30T10:00:00.000Z', mode, screens };
  return { run: run as unknown as CheckedFindings['run'], findings: { findings, inCode: [] } };
}

const entry = (id: string, severity: Severity, until: string): Entry => ({
  ...{ id, severity, until, class: 'overflow', route: 'home', language: 'hi' },
  ...{ title: id, reason: 'The page goes away.' },
});

test('says what became of every finding', () => {
  const before = checked([
    finding('gone', 'serious', 'small', 'large'),
    finding('stays', 'minor', 'small'),
    finding('grows', 'minor', 'small'),
    finding('shrinks', 'critical', 'small'),
  ]);
  const after = checked([
    finding('grows', 'critical', 'small'),
    finding('arrives', 'minor', 'large'),
    finding('shrinks', 'minor', 'small'),
    finding('stays', 'minor', 'large'),
  ]);
  const { changes, before: earlier } = compareRuns(before, after, { today: TODAY });
  expect(changes).toEqual([
    { id: 'arrives', status: 'new', severity: 'minor' },
    { id: 'grows', status: 'worse', severity: 'critical', was: 'minor' },
    { id: 'shrinks', status: 'same', severity: 'minor' },
    { id: 'stays', status: 'same', severity: 'minor' },
    { id: 'gone', status: 'fixed', severity: 'serious' },
  ]);
  expect(earlier).toEqual({ name: 'Shop', startedAt: '2027-01-30T10:00:00.000Z' });
});

test('calls a finding fixed only when all its screens were captured again', () => {
  const before = checked([
    finding('on both', 'serious', 'small', 'large'),
    finding('on one', 'serious', 'small'),
  ]);
  const { changes } = compareRuns(before, checked([], { failed: ['large'] }), { today: TODAY });
  expect(changes).toEqual([
    { id: 'on one', status: 'fixed', severity: 'serious' },
    { id: 'on both', status: 'unchecked', severity: 'serious' },
  ]);
});

test('stops a build only for what is new, bad enough and not accepted', () => {
  const before = checked([finding('old', 'critical', 'small')]);
  const after = checked([
    finding('old', 'critical', 'small'),
    finding('new', 'serious', 'small'),
    finding('small thing', 'minor', 'small'),
    finding('known', 'serious', 'small'),
    finding('overdue', 'serious', 'small'),
    finding('known, but worse now', 'critical', 'small'),
  ]);
  const accepted = [
    entry('known', 'serious', TODAY),
    entry('overdue', 'serious', '2027-01-30'),
    entry('known, but worse now', 'serious', '2027-12-31'),
  ];
  const { changes } = compareRuns(before, after, { accepted, failOn: 'serious', today: TODAY });
  const failing = changes.filter(({ fails }) => fails).map(({ id }) => id);
  expect(failing.toSorted()).toEqual(['known, but worse now', 'new', 'overdue']);
  const { fresh, same, expired, accepted: known } = groupChanges(changes);
  const ids = (group: typeof changes) => group.map(({ id }) => id);
  expect(ids(fresh)).toEqual(['known, but worse now', 'new', 'small thing']);
  expect(ids(same)).toEqual(['old']);
  expect(ids(expired)).toEqual(['overdue']);
  expect(ids(known)).toEqual(['known']);
});

test('counts everything as new without an earlier run', () => {
  const after = checked([finding('one', 'minor', 'small')]);
  const comparison = compareRuns(undefined, after, { failOn: 'minor', today: TODAY });
  expect(comparison).not.toHaveProperty('before');
  expect(comparison.changes).toEqual([
    { id: 'one', status: 'new', severity: 'minor', fails: true },
  ]);
});

test('knows a glued sentence again when a screen starts or stops to show it', () => {
  const glued = (id: string, whole: string, ...screens: string[]) => ({
    ...finding(id, 'serious', ...screens),
    ...{
      code: { file: 'src/Cart.tsx', line: 1 },
      message: { id: 'concatenated.open', params: { whole } },
    },
  });
  const inCode = (id: string, whole: string) => {
    const { occurrences: _, route: __, ...rest } = glued(id, whole);
    return rest;
  };
  const side = (onScreens: object[], code: object[]) => {
    const { run } = checked([]);
    return { run, findings: { findings: onScreens, inCode: code } } as unknown as CheckedFindings;
  };
  const hidden = side([], [inCode('code 1', 'Free above {n}'), inCode('code 2', 'Order {n}')]);
  const shown = side([glued('hindi 1', 'Free above {n}', 'small')], []);
  const statuses = (before: CheckedFindings, after: CheckedFindings) =>
    compareRuns(before, after, { today: TODAY }).changes.map(({ id, status }) => [id, status]);
  expect(statuses(hidden, shown)).toEqual([
    ['hindi 1', 'same'],
    ['code 2', 'fixed'],
  ]);
  expect(statuses(shown, hidden)).toEqual([
    ['code 2', 'new'],
    ['code 1', 'same'],
  ]);
});

test('does not compare translations with stress text', () => {
  const stress = checked([], { mode: 'pseudo' });
  expect(() => compareRuns(checked([]), stress, { today: TODAY })).toThrow('stress text');
});

test('knows which accepted findings are gone, and which it cannot know', () => {
  const accepted = [
    entry('there', 'minor', TODAY),
    entry('gone', 'minor', TODAY),
    { ...entry('elsewhere', 'minor', TODAY), language: 'ta' },
  ];
  const now = [finding('there', 'minor', 'small')];
  expect(goneFrom(checked(now), accepted).map(({ id }) => id)).toEqual(['gone']);
  expect(goneFrom(checked(now, { failed: ['large'] }), accepted)).toEqual([]);
});
