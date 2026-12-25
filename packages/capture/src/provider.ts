import type { Meaning } from './schema';

/** A language by its code and its English name, for example hi and Hindi. */
export interface NamedLanguage {
  code: string;
  name: string;
}

/** What someone who shortens a translation has to know. Never holds a value from the screen. */
export interface ShortenTask {
  from: NamedLanguage;
  to: NamedLanguage;
  /** The message in the source language, with its placeholders, and the translation now. */
  source: string;
  current: string;
  /** Name of the screen, and what the text is there: a button, a heading and so on. */
  screen: string;
  role: string;
  /** Length of the translation in characters as a reader counts them, and how many fit. */
  length: { now: number; most: number };
  /** Suggestions of earlier rounds that did not fit. */
  tooLong: string[];
  /** Words of the source language and how the app translates them. */
  glossary: Record<string, string>;
  tone?: string;
}

export interface BackTask {
  texts: string[];
  /** The language of the texts, and the one to translate them to. */
  from: NamedLanguage;
  to: NamedLanguage;
  role: string;
}

export interface CompareTask {
  original: string;
  texts: string[];
  language: NamedLanguage;
  role: string;
}

/**
 * Suggests shorter translations: a language model, a service, or a list. The three questions are
 * separate, so that whoever translates back does not see the original.
 */
export interface Provider {
  /** Shown in the report. */
  name: string;
  model?: string;
  /** Shorter translations, best first. They are measured later and may be too long. */
  shorten(task: ShortenTask): Promise<string[]>;
  /** One translation for each text, in the same order. */
  translateBack(task: BackTask): Promise<string[]>;
  /** One answer for each text: whether it says what the original says. */
  compare(task: CompareTask): Promise<Meaning[]>;
}

/** Thrown when there is no usable answer to one task. The next task may go well. */
export class NoAnswer extends Error {
  override name = 'NoAnswer';
}
