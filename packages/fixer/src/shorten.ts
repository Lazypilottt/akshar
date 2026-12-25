/**
 * Finds shorter translations for texts that do not fit. Whoever is asked only makes suggestions:
 * each one is measured here with the fonts of the app, checked for lost placeholders and broken
 * letters, and translated back to see whether it still says the same.
 */
import {
  NoAnswer,
  readRunMessages,
  type NamedLanguage,
  type Provider,
  type ShortenTask,
} from '@akshar/capture';
import type { Finding, Meaning, Size, TranslationFix } from '@akshar/capture/schema';
import { scriptOfText } from '@akshar/checkers';
import { getLanguage, graphemes } from '@akshar/script';
import { brokenVowels, looseMarks } from '@akshar/script/shape';
import type { Place } from './css';
import { fits, sizeAt, tightest } from './measure';
import { fillIn, sameBlocks, valuesOn, withoutBlocks } from './message';
import type { CheckedRun } from './run';

/** How often to ask again with the texts that were too long, and when to stop. */
const ROUNDS = 3;
const ENOUGH = 3;

export interface Wishes {
  glossary: Record<string, Record<string, string>>;
  tone?: string | undefined;
}

/** One message in one language that does not fit somewhere. */
export interface Job {
  language: string;
  key: string;
  source: string;
  current: string;
  findings: Finding[];
  /** Each place with the words that it shows for the placeholders. */
  places: { place: Place; values: string[] }[];
  size: Size;
  task: ShortenTask;
}

const named = (code: string): NamedLanguage => ({
  code,
  name: getLanguage(code)?.name ?? new Intl.DisplayNames('en', { type: 'language' }).of(code)!,
});

const isTooWide = ({ class: kind, message }: Finding) =>
  kind === 'overflow' || message.id === 'cut-syllable.browser';

/** Collects the messages to ask for. Says why a finding is left out. */
export async function jobsOf(
  checked: CheckedRun,
  { glossary, tone }: Wishes,
  onNote: (note: string) => void,
): Promise<Job[]> {
  const { run, folder } = checked;
  const messagesOf = new Map<string, Record<string, string>>();
  for (const language of [run.sourceLanguage, ...run.languages]) {
    messagesOf.set(language, await readRunMessages(folder, run, language));
  }
  const sources = messagesOf.get(run.sourceLanguage)!;
  const jobs = new Map<string, Job>();
  for (const finding of checked.findings.filter(isTooWide)) {
    const { language, text } = finding;
    const messages = messagesOf.get(language)!;
    const key = keyOf(finding, messages, sources);
    const skip = (why: string) => onNote(`Left out: ${language} “${text}”. ${why}`);
    if (key === undefined) {
      skip('Its message is not in the translation files, or not the only one with these words.');
      continue;
    }
    const current = messages[key]!;
    const source = sources[key];
    if (source === undefined) {
      skip(`${key} has no text in the source language.`);
      continue;
    }
    if (/<[^>]*>/.test(current)) {
      skip(`${key} has tags in it.`);
      continue;
    }
    const all = await checked.places(finding);
    const places = all.flatMap((place) => {
      const values = valuesOn(place.text.text, current);
      return values && sizeAt(place.text.text, place, checked.fonts) ? [{ place, values }] : [];
    });
    if (places.length === 0) {
      skip(`The screen shows something other than ${key}, or its font is not known.`);
      continue;
    }
    const name = `${language}\n${key}`;
    const known = jobs.get(name);
    if (known) {
      known.findings.push(finding);
      known.places.push(...places);
      known.size = sizeOf(current, known, checked)!;
      known.task.length = lengthOf(current, known.size);
      continue;
    }
    const route = run.routes.find((item) => item.id === finding.route)!;
    const job = { language, key, source, current, findings: [finding], places };
    const size = sizeOf(current, job, checked)!;
    const words = Object.entries(glossary[language] ?? {}).filter(([word]) =>
      source.toLowerCase().includes(word.toLowerCase()),
    );
    jobs.set(name, {
      ...job,
      size,
      task: {
        ...{ from: named(run.sourceLanguage), to: named(language), source, current },
        screen: route.state ? `${route.name}, ${route.state}` : route.name,
        role: places[0]!.place.text.role,
        length: lengthOf(current, size),
        tooLong: [],
        glossary: Object.fromEntries(words),
        ...(tone !== undefined && { tone }),
      },
    });
  }
  return [...jobs.values()];
}

/** The key that the app marks, or the only one with the same words in both languages. */
function keyOf(
  { key, text, sourceText }: Finding,
  messages: Record<string, string>,
  sources: Record<string, string>,
): string | undefined {
  if (key !== undefined) return messages[key] === undefined ? undefined : key;
  const same = Object.keys(messages).filter(
    (name) =>
      valuesOn(text, messages[name]!) !== undefined &&
      (sourceText === undefined || valuesOn(sourceText, sources[name] ?? '') !== undefined),
  );
  return same.length === 1 ? same[0] : undefined;
}

const lengthOf = (message: string, { need, room }: Size) => {
  const now = graphemes(message).length;
  return { now, most: Math.max(1, Math.floor((now * room) / need)) };
};

/** The size of a message where it fits worst, or undefined when a font lacks its letters. */
function sizeOf(
  message: string,
  { places, current }: Pick<Job, 'places' | 'current'>,
  checked: CheckedRun,
) {
  const sizes = places.map(({ place, values }) =>
    sizeAt(fillIn(message, current, values), place, checked.fonts),
  );
  return sizes.includes(undefined) ? undefined : tightest(sizes as Size[]);
}

/** Whether a suggestion can stand in for the translation at all. */
function isSound(text: string, { language, current }: Job): boolean {
  if (text === '' || text === current || !sameBlocks(text, current)) return false;
  if (looseMarks(text).length > 0 || brokenVowels(text).length > 0) return false;
  if (/[\n<>]/.test(text)) return false;
  // The name of a placeholder says nothing about the language.
  return scriptOfText(withoutBlocks(text)) === getLanguage(language)?.script;
}

/** Asks for one message until enough suggestions fit, and checks what they mean. */
export async function shorten(
  job: Job,
  provider: Provider,
  checked: CheckedRun,
): Promise<TranslationFix> {
  const { language, key, source, current, size, task } = job;
  const dropped = { wide: 0, broken: 0, meaning: 0 };
  const seen = new Set<string>();
  const fitting: { text: string; size: Size }[] = [];
  const tooLong: string[] = [];
  for (let round = 0; round < ROUNDS && fitting.length < ENOUGH; round++) {
    const texts = await provider.shorten({ ...task, tooLong: [...tooLong] });
    for (const text of texts.map((item) => item.normalize('NFC').trim())) {
      if (seen.has(text)) continue;
      seen.add(text);
      const size = isSound(text, job) ? sizeOf(text, job, checked) : undefined;
      if (!size) dropped.broken++;
      else if (fits(size)) fitting.push({ text, size });
      else {
        dropped.wide++;
        tooLong.push(text);
      }
    }
  }
  const candidates: TranslationFix['candidates'] = [];
  if (fitting.length > 0) {
    const texts = fitting.map(({ text }) => text);
    const { role, from, to } = task;
    const backs = await provider.translateBack({ texts, from: to, to: from, role });
    const meanings = await provider.compare({
      original: source,
      texts: backs,
      language: from,
      role,
    });
    if (backs.length !== texts.length || meanings.length !== texts.length) {
      throw new NoAnswer('The number of answers does not match the number of texts.');
    }
    fitting.forEach(({ text, size }, index) => {
      const meaning = meanings[index]!;
      if (meaning === 'different') dropped.meaning++;
      else candidates.push({ text, size, meaning, back: backs[index]! });
    });
  }
  // The order of the provider stays within the same meaning.
  const rank = (meaning: Meaning) => (meaning === 'same' ? 0 : 1);
  candidates.sort((a, b) => rank(a.meaning) - rank(b.meaning));
  const findings = job.findings.map(({ id }) => id);
  return { language, key, findings, source, current, size, candidates, dropped };
}
