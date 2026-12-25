import type { Shaping } from '@akshar/capture/schema';
import { useEffect, useState } from 'react';
import { useReportSource } from '../report/context';

const files = new Map<string, Promise<Shaping | null>>();
function read(url: string) {
  const known = files.get(url);
  if (known) return known;
  const loading = fetch(url)
    .then((response) => (response.ok ? (response.json() as Promise<Shaping>) : null))
    .catch(() => null);
  files.set(url, loading);
  return loading;
}

/** The shapes of one language: undefined while they are loading, null without any. */
export function useShaping(language: string): Shaping | null | undefined {
  const { base } = useReportSource();
  const url = `${base}shaping/${language}.json`;
  const [loaded, setLoaded] = useState<{ url: string; file: Shaping | null }>();
  useEffect(() => {
    let current = true;
    void read(url).then((file) => {
      if (current) setLoaded({ url, file });
    });
    return () => {
      current = false;
    };
  }, [url]);
  return loaded?.url === url ? loaded.file : undefined;
}
