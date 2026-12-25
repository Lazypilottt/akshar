import type { CapturedText, CodePart, CodeProblem } from '@akshar/capture/schema';
import { params, type Checker, type Problem } from './types';
import { fixedParts, loosely } from './wording';

/** Fewer letters could stand anywhere, and would not show where a text comes from. */
const ENOUGH_LETTERS = 2;
const letters = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

interface Known {
  problem: CodeProblem;
  /** One pattern per text on the screen. Those without a message can be anything, or missing. */
  runs: { pattern: RegExp; hasMessage: boolean }[];
}

/** Finds the problems of the source code on the screens of one language. */
export class CodeOnScreen {
  readonly #known: Known[];

  constructor(
    problems: readonly CodeProblem[],
    messages: Record<string, string>,
    /** Shown where a translation is missing. */
    source: Record<string, string>,
    /** Collects the problems that some screen shows. */
    private readonly seen: Set<CodeProblem>,
  ) {
    const text = (key: string) => messages[key] ?? source[key];
    this.#known = problems.flatMap((problem): Known[] => {
      if (!problem.runs) return [];
      const runs = problem.runs.map((parts) => patternOf(parts, text));
      const fixed = runs.reduce((sum, run) => sum + run.letters, 0);
      // Parts in elements of their own look like texts of their own, so only a sure mistake counts.
      if (fixed < ENOUGH_LETTERS || (runs.length > 1 && !problem.certain)) return [];
      return [{ problem, runs }];
    });
  }

  /** The problem that a text belongs to. `isWhole` says that one message explains all of it. */
  at(
    texts: readonly CapturedText[],
    index: number,
    isWhole: (text: CapturedText) => boolean,
  ): CodeProblem | undefined {
    const found = this.#known.find(
      ({ runs }) => follows(runs, texts, index) && !(runs.length === 1 && isWhole(texts[index]!)),
    );
    if (found) this.seen.add(found.problem);
    return found?.problem;
  }
}

/** Whether the texts from this one on are the parts of a problem, one after the other. */
function follows(runs: Known['runs'], texts: readonly CapturedText[], start: number): boolean {
  let at = start;
  let isFirst = true;
  let maySkip = 0;
  for (const { pattern, hasMessage } of runs) {
    if (!hasMessage) {
      if (!isFirst) maySkip++;
      continue;
    }
    const range = isFirst ? [at] : Array.from({ length: maySkip + 1 }, (_, step) => at + step);
    const found = range.find((index) => texts[index] && pattern.test(texts[index].text));
    if (found === undefined) return false;
    at = found + 1;
    isFirst = false;
    maySkip = 0;
  }
  return !isFirst;
}

function patternOf(parts: CodePart[], text: (key: string) => string | undefined) {
  let fixed = 0;
  const patterns = parts.map(({ keys, text: words, value, optional }, index) => {
    let pattern = ANY_VALUE;
    const forms = (keys?.map(text) ?? [words]).filter((form) => form !== undefined);
    if (value === undefined && forms.length > 0) {
      if (keys) fixed += Math.min(...forms.map(letters));
      const known = forms.map((form) => {
        // The browser does not show the space at the start and at the end.
        const start = index === 0 ? form.trimStart() : form;
        return messagePattern(index === parts.length - 1 ? start.trimEnd() : start);
      });
      pattern = `(?:${known.join('|')})`;
    }
    return optional ? `(?:${pattern})?` : pattern;
  });
  return {
    pattern: new RegExp(`^\\s*${patterns.join('')}\\s*$`, 'iu'),
    hasMessage: parts.some(({ keys }) => keys !== undefined),
    letters: fixed,
  };
}

const ANY_VALUE = '[^]*?[\\p{L}\\p{N}][^]*?';

/** A message as a pattern, with any text for the values and the tags. */
const messagePattern = (message: string) =>
  fixedParts(message)
    .map((pieces) => pieces.map(loosely).join('[^]+?'))
    .join('[^]*?');

/** Class 9: texts that the code puts together from pieces. */
export const concatenated: Checker = ({ capture, language, wording, code }) => {
  if (!code) return [];
  return capture.texts.flatMap((text, index): Problem[] => {
    const found = code.at(capture.texts, index, (one) => wording.isWhole(one.text, one.key));
    if (!found) return [];
    const { message, severity, place } = found;
    return [
      {
        ...{ class: 'concatenated', severity, text, area: text.box, code: place },
        message: {
          id: message.id as Problem['message']['id'],
          params: params({
            ...message.params,
            ...{ role: text.role, text: text.text, language: language.code },
          }),
        },
      },
    ];
  });
};
