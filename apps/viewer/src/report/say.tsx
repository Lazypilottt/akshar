import {
  renderMessage,
  renderReason,
  type FindingText,
  type Rendering,
} from '@akshar/checkers/messages';
import type { ReactNode } from 'react';
import type { Translate } from '../i18n';

type Message = Parameters<typeof renderMessage>[0];

/** Something from the checked app or from its code. It stays as it is in every language. */
export function Quote({ lang, children }: { lang?: string | undefined; children: ReactNode }) {
  return (
    <span translate="no" lang={lang}>
      {children}
    </span>
  );
}

/** A character that no text contains. It stands before and after a quote. */
const MARK = '\ue000';
/** Values that are in the language of the finding. The others are names and code. */
const IN_ITS_LANGUAGE = new Set([
  ...['text', 'hidden', 'words', 'found', 'expected', 'sign', 'right', 'typed'],
  ...['syllable', 'shown', 'rest'],
]);

const renderingOf = ({ locale, findings }: Translate): Rendering => ({
  catalog: findings,
  locale,
});

/** The texts of a finding as plain strings, for labels. */
export const findingText = (t: Translate, message: Message): FindingText =>
  renderMessage(message, renderingOf(t));

function markQuotes(text: string, language: string | undefined): ReactNode {
  return text.split(MARK).map((part, index) => {
    if (index % 2 === 0) return part;
    const isCode = part.startsWith(' ');
    return (
      <Quote key={index} lang={isCode ? undefined : language}>
        {part.slice(1)}
      </Quote>
    );
  });
}

/** Marks a quote, and says with its first character what it is. */
const quote = (text: string, param: string) =>
  `${MARK}${IN_ITS_LANGUAGE.has(param) ? 'a' : ' '}${text}${MARK}`;

/** The texts of a finding for the page, where quotes are marked as such. */
export function sayFinding(t: Translate, message: Message): Record<keyof FindingText, ReactNode> {
  const { language } = message.params;
  const { title, cause, fix } = renderMessage(message, { ...renderingOf(t), quote });
  const say = (text: string) =>
    markQuotes(text, language === undefined ? undefined : `${language}`);
  return { title: say(title), cause: say(cause), fix: say(fix) };
}

/** Why a rule for the style sheet helps. */
export const sayReason = (t: Translate, reason: Message): ReactNode =>
  markQuotes(renderReason(reason, { ...renderingOf(t), quote }), undefined);
