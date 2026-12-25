import data from '../../../data/languages.json' with { type: 'json' };

/** ISO 15924 codes of the scripts Akshar understands. */
export type ScriptCode =
  'Deva' | 'Beng' | 'Guru' | 'Gujr' | 'Orya' | 'Taml' | 'Telu' | 'Knda' | 'Mlym' | 'Arab';

export interface Language {
  /** BCP 47 primary language subtag. */
  code: string;
  name: string;
  nativeName: string;
  script: ScriptCode;
  direction: 'ltr' | 'rtl';
  /** Default font family, from the Noto project. */
  font: string;
  /** CLDR default numbering system. */
  digits: string;
}

export const LANGUAGES = data.languages as readonly Language[];

/** Looks a language up by tag; region and script subtags are ignored ("hi-IN" finds Hindi). */
export function getLanguage(tag: string): Language | undefined {
  const primary = tag.toLowerCase().split(/[-_]/)[0];
  return LANGUAGES.find((language) => language.code === primary);
}

const SCRIPTS = new Set<string>(LANGUAGES.map(({ script }) => script));
/** Whether a script is one of those that Akshar knows, and not one for signs that all share. */
export const isLetterScript = (script: string) => SCRIPTS.has(script);
