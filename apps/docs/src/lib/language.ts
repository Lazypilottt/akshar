import { getLanguage, words } from '@akshar/script';

/** The language that stands for a script, when a text does not say its own. */
const USUAL: Record<string, string> = {
  ...{ Deva: 'hi', Beng: 'bn', Guru: 'pa', Gujr: 'gu', Orya: 'or' },
  ...{ Taml: 'ta', Telu: 'te', Knda: 'kn', Mlym: 'ml', Arab: 'ur' },
};

export interface Part {
  text: string;
  lang?: string;
}

/**
 * Parts a text into English and the languages of India, so that each part can say its language.
 * Browsers and screen readers need that, and the style sheet gives Indian scripts more room.
 */
export function parts(text: string, language?: string): Part[] {
  const own = language && getLanguage(language);
  const list: Part[] = [];
  let end = 0;
  for (const word of words(text)) {
    const lang = own && own.script === word.script ? own.code : USUAL[word.script];
    if (!lang) continue;
    const between = text.slice(end, word.start);
    const last = list.at(-1);
    if (last?.lang === lang && !/[A-Za-z0-9“”]/.test(between)) last.text += between + word.text;
    else {
      if (between) list.push({ text: between });
      list.push({ text: word.text, lang });
    }
    end = word.end;
  }
  if (end < text.length) list.push({ text: text.slice(end) });
  return list;
}
