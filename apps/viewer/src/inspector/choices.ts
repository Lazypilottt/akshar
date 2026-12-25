import { SCHEMA_VERSION } from '@akshar/capture/kinds';
import type { Patch } from '@akshar/capture/schema';
import { useMemo, useSyncExternalStore } from 'react';
import type { Report, TranslationFix } from '../report/model';

/** The shorter translations that the reader chose, by language and message key. */
type Choices = Record<string, string>;

const nameOf = ({ language, key }: Pick<TranslationFix, 'language' | 'key'>) =>
  `${language}/${key}`;
/** Another run can have other translations, so each has its own choices. */
const storageKey = ({ run }: Report) => `akshar.choices.${run.name}.${run.startedAt}`;

const listeners = new Set<() => void>();
/** What was read last, so that the same choices are the same object. */
const cache = new Map<string, { text: string | null; choices: Choices }>();
/** Takes the place of the storage where a page may not have one. */
const memory = new Map<string, string>();

function read(key: string): Choices {
  let text = memory.get(key) ?? null;
  try {
    text = localStorage.getItem(key) ?? text;
  } catch {
    // The choices then last until the page closes.
  }
  const known = cache.get(key);
  if (known?.text === text) return known.choices;
  const choices = JSON.parse(text ?? '{}') as Choices;
  cache.set(key, { text, choices });
  return choices;
}

function write(key: string, choices: Choices) {
  const text = JSON.stringify(choices);
  memory.set(key, text);
  try {
    localStorage.setItem(key, text);
  } catch {
    // See above.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  addEventListener('storage', notify);
  return () => {
    listeners.delete(notify);
    removeEventListener('storage', notify);
  };
}

export function useChoices(report: Report) {
  const key = storageKey(report);
  const choices = useSyncExternalStore(subscribe, () => read(key));
  return useMemo(
    () => ({
      count: patchOf(report, choices).changes.length,
      chosen: (fix: TranslationFix): string | undefined => choices[nameOf(fix)],
      choose: (fix: TranslationFix, text: string | undefined) => {
        const { [nameOf(fix)]: _, ...rest } = read(key);
        write(key, text === undefined ? rest : { ...rest, [nameOf(fix)]: text });
      },
      patch: () => patchOf(report, read(key)),
    }),
    [report, key, choices],
  );
}

/** The chosen translations as a file. Akshar never writes into the app itself. */
export function patchOf(report: Report, choices: Choices): Patch {
  const changes = [...new Set(report.shorter.values())].flatMap((fix) => {
    const to = choices[nameOf(fix)];
    const { language, key, current: from, candidates } = fix;
    return to !== undefined && candidates.some(({ text }) => text === to)
      ? [{ language, key, from, to }]
      : [];
  });
  return { schemaVersion: SCHEMA_VERSION, name: report.run.name, changes };
}

export const PATCH_FILE = 'akshar-translations.json';

export function download(patch: Patch) {
  const file = new Blob([`${JSON.stringify(patch, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = PATCH_FILE;
  link.click();
  URL.revokeObjectURL(url);
}
