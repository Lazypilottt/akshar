import type { Change, Comparison, Findings, Fixes, Run } from '@akshar/capture/schema';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { useMemo } from 'react';
import { ReportProvider, type ReportState } from '../report/context';
import { createReport } from '../report/model';
import { ToastProvider } from '../ui';
import { createAppRouter } from './router';

/** Every view in every state. The pictures come from "pnpm sample-report". */
export default {
  title: 'App/Views',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

function View({
  at = '/',
  base = 'sample/',
  state,
}: {
  at?: string;
  base?: string;
  state: ReportState;
}) {
  const router = useMemo(
    () => createAppRouter(createMemoryHistory({ initialEntries: [at] })),
    [at],
  );
  return (
    <ToastProvider>
      <ReportProvider base={base} state={state}>
        <RouterProvider router={router} />
      </ReportProvider>
    </ToastProvider>
  );
}

const fixed = (state: ReportState, at?: string): StoryObj => ({
  render: () => <View state={state} {...(at && { at })} />,
});

/** A view of the sample report, changed first where a state needs it. */
const sample = (
  at: string,
  change: (run: Run, findings: Findings) => [Run, Findings] = (run, findings) => [run, findings],
  base = 'sample/',
): StoryObj => ({
  loaders: [
    async () => {
      const read = async <T,>(file: string) => (await (await fetch(`${base}${file}`)).json()) as T;
      const [run, findings] = change(
        await read<Run>('run.json'),
        await read<Findings>('findings.json'),
      );
      return { report: createReport(run, findings, await read<Fixes>('fixes.json')) };
    },
  ],
  render: (_, { loaded }) => (
    <View at={at} base={base} state={{ status: 'ready', report: loaded['report'] as never }} />
  ),
});

const failSome = (run: Run, findings: Findings): [Run, Findings] => {
  const failed = (id: string) => id.startsWith('home--ta');
  const screens = run.screens.map(({ screenshot, capture, ...screen }) =>
    failed(screen.id)
      ? {
          ...screen,
          status: 'failed' as const,
          error: 'Timeout: "main h1" did not appear in 30 s.',
        }
      : { ...screen, ...(screenshot && { screenshot }), ...(capture && { capture }) },
  );
  return [
    { ...run, screens },
    {
      ...findings,
      findings: findings.findings.filter((f) => `${f.route}--${f.language}` !== 'home--ta'),
    },
  ];
};

export const Loading = fixed({ status: 'loading' });
export const NoReport = fixed({ status: 'none' });
export const OtherVersion = fixed({ status: 'version', found: '2.0' });
export const Broken = fixed({ status: 'broken', detail: 'findings.json is missing.' });
export const UnknownAddress = fixed({ status: 'none' }, '/nowhere');

export const Wall = sample('/');
export const StressText = sample('/', (run, findings) => [{ ...run, mode: 'pseudo' }, findings]);
export const WallSmallest = sample('/?zoom=56');
export const WallFiltered = sample('/?severity=critical&language=ta,ur');
export const WallNothingMatches = sample('/?language=hi&kind=overflow&severity=critical');
export const WallWithFailedScreens = sample('/', failSome);
export const WallWithoutFindings = sample('/', (run, findings) => [
  run,
  { ...findings, findings: [], inCode: [] },
]);
export const FindingsTable = sample('/findings');
export const FindingsInCode = sample('/findings?kind=concatenated');
export const FindingsOnlyInCode = sample('/findings', (run, findings) => [
  run,
  { ...findings, findings: [] },
]);
export const Inspector = sample('/screen/home/ta');
export const InspectorSuggestions = sample('/screen/profile/hi?finding=9a376f67af74');
export const InspectorNothingShorter = sample('/screen/cart/te?finding=d1e29c25f7ec');
export const InspectorDesktop = sample(
  '/screen/home/ur?variant=desktop--chromium--contrast&show=target',
);
/** The same screen in three browsers, from a real run. */
const browsers = (at: string, change?: Parameters<typeof sample>[1]) =>
  sample(at, change, 'browsers/');
export const CompareBrowsers = browsers('/screen/search/ur?show=browsers');
/** All browsers agree in the sample, so one finding is taken out of WebKit here. */
export const CompareBrowsersDiffer = browsers(
  '/screen/search/ur?show=browsers',
  (run, { findings, ...rest }) => [
    run,
    {
      ...rest,
      findings: findings.map((finding) =>
        finding.class === 'untranslated'
          ? {
              ...finding,
              occurrences: finding.occurrences.filter((place) => !place.screen.includes('webkit')),
            }
          : finding,
      ),
    },
  ],
);
export const CompareBrowsersFailed = browsers('/screen/home/ta?show=browsers', (run, findings) => [
  {
    ...run,
    screens: run.screens.map((screen) =>
      screen.engine === 'webkit'
        ? { ...screen, status: 'failed', error: 'Timeout: "main h1" did not appear in 30 s.' }
        : screen,
    ),
  },
  findings,
]);
/** The viewer itself in its other languages. */
const inHindi = (story: StoryObj): StoryObj => ({ ...story, globals: { language: 'hi' } });
const inTamil = (story: StoryObj): StoryObj => ({ ...story, globals: { language: 'ta' } });
export const WallInHindi = inHindi(Wall);
export const WallInTamil = inTamil(Wall);
export const FindingsInHindi = inHindi(FindingsTable);
export const FindingsInTamil = inTamil(FindingsTable);
export const InspectorInHindi = inHindi(InspectorSuggestions);
export const InspectorInTamil = inTamil(Inspector);

export const InspectorSource = sample('/screen/cart/en');
export const InspectorFailedScreen = sample('/screen/home/ta', failSome);
export const InspectorUnknownScreen = sample('/screen/nowhere/ta');

/** What changed between two builds of the demo shop. */
const compared = (
  at: string,
  change: (changes: Change[]) => Change[] = (changes) => changes,
  withBefore = true,
): StoryObj => ({
  loaders: [
    async () => {
      const read = async <T,>(file: string) =>
        (await (await fetch(`compared/${file}`)).json()) as T;
      const [run, findings, { before, ...rest }] = await Promise.all([
        read<Run>('run.json'),
        read<Findings>('findings.json'),
        read<Comparison>('compare.json'),
      ]);
      const earlier = {
        run: await read<Run>('before/run.json'),
        findings: await read<Findings>('before/findings.json'),
      };
      // A fixed time, so that the picture of this story stays the same.
      const since = before && withBefore && { ...before, startedAt: '2027-01-15T09:00:00' };
      const comparison = {
        ...{ ...rest, changes: change(rest.changes) },
        ...(since && { before: since }),
      };
      const both = { comparison, ...(withBefore && { before: earlier }) };
      return { report: createReport(run, findings, undefined, both) };
    },
  ],
  render: (_, { loaded }) => (
    <View at={at} base="compared/" state={{ status: 'ready', report: loaded['report'] as never }} />
  ),
});
export const CompareRuns = compared('/compare');
export const CompareRunsFixed = compared('/compare?show=fixed');
export const CompareRunsInCode = compared('/compare?kind=concatenated');
export const CompareRunsAccepted = compared('/compare?show=accepted', (changes) =>
  changes.map((change) =>
    change.accepted ? { ...change, accepted: { ...change.accepted, until: '2027-03-31' } } : change,
  ),
);
/** The first new finding was milder before, and the second one was accepted until last year. */
export const CompareRunsWorse = compared('/compare', (changes) =>
  changes.map((change, index) => {
    const accepted = { reason: 'Waits for the new design.', until: '2026-12-31' };
    if (index === 0) return { ...change, status: 'worse', was: 'minor' };
    return index === 1 ? { ...change, accepted, expired: true } : change;
  }),
);
export const CompareRunsUnchecked = compared('/compare?show=unchecked', (changes) =>
  changes.map((change) =>
    change.status === 'fixed' ? { ...change, status: 'unchecked' } : change,
  ),
);
export const CompareRunsNothingNew = compared('/compare?show=new', (changes) =>
  changes.filter(({ status }) => status !== 'new'),
);
export const CompareRunsNothingMatches = compared('/compare?language=ur&show=fixed');
export const CompareRunsFirst = compared(
  '/compare',
  (changes) =>
    changes
      .filter(({ status }) => status !== 'fixed')
      .map((change) => ({ ...change, status: 'new' })),
  false,
);
export const CompareRunsNone = sample('/compare');
export const CompareRunsInHindi = inHindi(CompareRuns);
export const CompareRunsInTamil = inTamil(CompareRuns);
