import type { CSSProperties } from 'react';
import { DIGITS } from '@akshar/script';
import {
  formatDate,
  formatMoney,
  formatNumber,
  groupDigits,
  localDigits,
  toDigits,
} from '../format';
import type { Value } from '../values';
import type { Mechanism } from './types';

/** The CSS mistakes. */
export function plantedStyle(how: Mechanism): CSSProperties | undefined {
  switch (how.mechanism) {
    case 'fixed-width':
    case 'tight-box':
      return {
        width: how.px,
        minWidth: 0,
        paddingInline: 8,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        justifyContent: 'start',
      };
    case 'spill':
      return {
        width: how.px,
        minWidth: 0,
        paddingInline: 8,
        whiteSpace: 'nowrap',
        justifyContent: 'start',
      };
    case 'ellipsis':
      return {
        display: 'block',
        maxWidth: how.px,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      };
    case 'fixed-height':
      return {
        height: `${how.em}em`,
        minHeight: 0,
        paddingBlock: 0,
        overflow: 'hidden',
        alignItems: 'start',
      };
    case 'tight-line':
      return { lineHeight: 0.9, overflow: 'hidden' };
    case 'font':
      return { fontFamily: how.family };
    case 'hard-wrap':
      return { whiteSpace: 'pre-line' };
    default:
      return undefined;
  }
}

/** The same CSS mistake as a rule of a style sheet. */
export function plantedRule(selector: string, how: Mechanism): string {
  const declarations = Object.entries(plantedStyle(how) ?? {}).map(([name, value]) => {
    const property = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const unit = typeof value === 'number' && value !== 0 && name !== 'lineHeight' ? 'px' : '';
    return `${property}: ${value}${unit} !important`;
  });
  return `${selector} { ${declarations.join('; ')} }`;
}

/** The string-handling mistakes, applied to the finished text. */
export function plantedText(how: Mechanism, text: string): string {
  switch (how.mechanism) {
    case 'text':
      return how.text;
    case 'slice':
      return `${text.slice(0, how.at)}…`;
    case 'hard-wrap':
      return how.at.reduceRight((all, at) => `${all.slice(0, at)}\n${all.slice(at)}`, text);
    default:
      return text;
  }
}

/** Writes a value the right way, or in the wrong way a plant asks for. */
export function writeValue(value: Value, lang: string, how?: Mechanism): string {
  if (how?.mechanism === 'number' && (value.kind === 'money' || value.kind === 'number')) {
    const right =
      value.kind === 'money' ? formatMoney(value.value, lang) : formatNumber(value.value, lang);
    if (how.style === 'western') {
      return right.replace(
        formatNumber(value.value, lang),
        localDigits(groupDigits(value.value, 'western'), lang),
      );
    }
    if (how.style === 'symbol-after') return `${formatNumber(value.value, lang)}₹`;
    return mixDigits(right, lang);
  }
  if (how?.mechanism === 'date' && value.kind === 'date') {
    const [year, month, day] = value.iso.split('-') as [string, string, string];
    if (how.style === 'us') return localDigits(`${month}/${day}/${year}`, lang);
    if (how.style === 'iso') return value.iso;
    if (how.style === 'english-month') return formatDate(value.iso, lang, 'en');
    return mixDigits(formatDate(value.iso, lang), lang);
  }
  switch (value.kind) {
    case 'money':
      return formatMoney(value.value, lang);
    case 'number':
      return formatNumber(value.value, lang);
    case 'code':
      return localDigits(String(value.value), lang);
    case 'date':
      return formatDate(value.iso, lang);
    case 'text':
      return value.id;
  }
}

/** Half of the number in the script's own digits, half in Latin digits. */
function mixDigits(text: string, lang: string): string {
  const native = { mr: 'deva', bn: 'beng', as: 'beng', gu: 'gujr', kn: 'knda' }[lang] ?? 'latn';
  const plain = [...text].map((char) => {
    for (const digits of Object.values(DIGITS)) {
      const index = [...digits].indexOf(char);
      if (index >= 0) return String(index);
    }
    return char;
  });
  const middle = Math.ceil(plain.filter((char) => /\d/.test(char)).length / 2);
  let seen = 0;
  return plain
    .map((char) => (/\d/.test(char) && seen++ < middle ? toDigits(char, native) : char))
    .join('');
}
