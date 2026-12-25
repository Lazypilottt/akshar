import type { Capture } from '@akshar/capture/schema';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { createReport, type Report } from './model';
import type { Reply, Request } from './worker';

export type ReportState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'version'; found: string }
  | { status: 'broken'; detail: string }
  | { status: 'ready'; report: Report };

interface Source {
  state: ReportState;
  /** Where the files are, ending in a slash. */
  base: string;
  /** Finds the screens that contain a text. */
  search: (text: string) => Promise<ReadonlySet<string>>;
}

const LOADING: Source = {
  state: { status: 'loading' },
  base: 'data/',
  search: () => Promise.resolve(new Set()),
};
const ReportContext = createContext<Source>(LOADING);
export const useReportSource = () => use(ReportContext);

/** For places that are only shown when there is a report. */
export function useReport(): Report {
  const { state } = useReportSource();
  if (state.status !== 'ready') throw new Error('The report is not loaded.');
  return state.report;
}

function connect(base: string, onState: (state: ReportState) => void) {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, (cells: ReadonlySet<string>) => void>();
  const send = (request: Request) => worker.postMessage(request);
  worker.addEventListener('message', ({ data }: MessageEvent<Reply>) => {
    if (data.type === 'matches') {
      waiting.get(data.id)?.(new Set(data.cells));
      waiting.delete(data.id);
    } else if (data.type === 'loaded') {
      onState({
        status: 'ready',
        report: createReport(data.run, data.findings, data.fixes, data.compared),
      });
    } else if (data.type === 'none') onState({ status: 'none' });
    else if (data.type === 'version') onState({ status: 'version', found: data.found });
    else onState({ status: 'broken', detail: data.detail });
  });
  worker.addEventListener('error', (event) =>
    onState({ status: 'broken', detail: event.message || 'The background worker did not start.' }),
  );
  send({ type: 'load', base: new URL(base, document.baseURI).href });
  let count = 0;
  const search = (text: string) =>
    new Promise<ReadonlySet<string>>((resolve) => {
      waiting.set(++count, resolve);
      send({ type: 'search', id: count, text });
    });
  return { search, stop: () => worker.terminate() };
}

export function ReportProvider({
  base = 'data/',
  state: fixed,
  children,
}: {
  base?: string;
  /** Stories show a state without loading anything. */
  state?: ReportState;
  children: ReactNode;
}) {
  const [source, setSource] = useState<Source>({ ...LOADING, base });
  useEffect(() => {
    if (fixed) return;
    const { search, stop } = connect(base, (state) => setSource({ state, base, search }));
    return stop;
  }, [base, fixed]);
  const value = fixed ? { ...LOADING, base, state: fixed } : source;
  return <ReportContext value={value}>{children}</ReportContext>;
}

/** The screens that contain a text, or undefined when nothing is known yet. */
export function useTextMatches(text: string): ReadonlySet<string> | undefined {
  const { search } = useReportSource();
  const [found, setFound] = useState<{ text: string; cells: ReadonlySet<string> }>();
  useEffect(() => {
    if (!text.trim()) return;
    let current = true;
    void search(text).then((cells) => {
      if (current) setFound({ text, cells });
    });
    return () => {
      current = false;
    };
  }, [search, text]);
  // Keeps the last answer while the next one is on its way, so that nothing flickers.
  return text.trim() ? found?.cells : undefined;
}

const captures = new Map<string, Promise<Capture | null>>();
function readCapture(url: string) {
  const known = captures.get(url);
  if (known) return known;
  const loading = fetch(url)
    .then((response) => (response.ok ? (response.json() as Promise<Capture>) : null))
    .catch(() => null);
  captures.set(url, loading);
  return loading;
}

/** The measured texts of one screen: undefined while they are loading, null without any. */
export function useCapture(id: string | undefined): Capture | null | undefined {
  const { base } = useReportSource();
  const url = id && `${base}captures/${id}.json`;
  const [loaded, setLoaded] = useState<{ url: string; capture: Capture | null }>();
  useEffect(() => {
    if (!url) return;
    let current = true;
    void readCapture(url).then((capture) => {
      if (current) setLoaded({ url, capture });
    });
    return () => {
      current = false;
    };
  }, [url]);
  if (!url) return null;
  return loaded?.url === url ? loaded.capture : undefined;
}
