import { checkFormats, type FormatProblem } from '@akshar/script';
import { params, type Checker, type Problem } from './types';

const SEVERITY: Record<FormatProblem, Problem['severity']> = {
  'mixed-digits': 'serious',
  'foreign-digits': 'serious',
  'date-order': 'serious',
  grouping: 'minor',
  'symbol-after': 'minor',
  'date-iso': 'minor',
  'english-month': 'minor',
};

/** Class 8: numbers, amounts and dates that are not written the way the language writes them. */
export const format: Checker = ({ capture, language }) =>
  capture.texts.flatMap((text) =>
    checkFormats(text.text, language.code).map(({ problem, found, expected }): Problem => ({
      class: 'format',
      severity: SEVERITY[problem],
      text,
      area: text.box,
      message: {
        id: `format.${problem}`,
        params: params({
          ...{ role: text.role, text: text.text, language: language.code },
          ...{ found, expected, locale: `${language.code}-IN` },
        }),
      },
    })),
  );
