import * as tables from './generated/unicode';
import type { PackedTable } from './generated/unicode';

/** Unpacks a table on first use into a function that looks up the value of a code point. */
function lookup({ values, data }: PackedTable): (codePoint: number) => string | undefined {
  let starts: Uint32Array | undefined;
  let ends: Uint32Array;
  let index: Uint8Array;
  const unpack = () => {
    const ranges = data.split(';');
    starts = new Uint32Array(ranges.length);
    ends = new Uint32Array(ranges.length);
    index = new Uint8Array(ranges.length);
    let position = 0;
    ranges.forEach((range, i) => {
      const [gap, length, value] = range.split(',').map((n) => (n === '' ? 0 : parseInt(n, 36)));
      starts![i] = position + gap!;
      ends[i] = starts![i]! + length!;
      index[i] = value ?? 0;
      position = ends[i]! + 1;
    });
    return starts;
  };
  return (codePoint) => {
    const from = starts ?? unpack();
    let low = 0;
    let high = from.length - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (codePoint < from[middle]!) high = middle - 1;
      else if (codePoint > ends[middle]!) low = middle + 1;
      else return values[index[middle]!];
    }
    return undefined;
  };
}

export const graphemeBreakOf = lookup(tables.graphemeBreak);
export const conjunctBreakOf = lookup(tables.conjunctBreak);
/** Whether a character is an emoji, or may become one. */
export const isPictographic = lookup(tables.pictographic);
export const syllabicCategoryOf = lookup(tables.syllabicCategory);
export const positionalCategoryOf = lookup(tables.positionalCategory);
export const joiningTypeOf = lookup(tables.joiningType);
const script = lookup(tables.script);
const extensions = lookup(tables.scriptExtensions);

/** The Script property as an ISO 15924 code: Zyyy for common characters, Zinh for inherited. */
export const scriptOf = (codePoint: number): string => script(codePoint) ?? 'Zzzz';

/** All scripts that use a character. The danda, for example, belongs to most scripts of India. */
export const scriptsOf = (codePoint: number): string[] =>
  extensions(codePoint)?.split(' ') ?? [scriptOf(codePoint)];
