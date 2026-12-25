import { LANGUAGES, scriptOf } from '@akshar/script';
import { params, type Checker, type Problem } from './types';
import { familiesOf, isGeneric, type TextPiece } from './typeset';

/**
 * Arrows, ⋮ and other signs of mathematics. Phones have them, but the short list of fonts does not:
 * see FONT_PROFILES.
 */
const MATHS = /[\u2190-\u22FF]/;

/** Class 4: letters that no font has, and letters that end up in a font nobody chose. */
export const missingGlyphs: Checker = ({ screen, capture, language, typeset }) => {
  const isKnown = (char: string) => screen.fonts === 'low-end-android' && MATHS.test(char);
  const problems: Problem[] = [];
  for (const text of capture.texts) {
    const layout = typeset(text);
    const add = (
      id: `missing-glyphs.${'boxes' | 'symbol' | 'not-loaded' | 'fallback' | 'mixed'}`,
      severity: Problem['severity'],
      script: string,
      values: Record<string, string | undefined>,
    ) =>
      problems.push({
        ...{ class: 'missing-glyphs', severity, text, area: text.box },
        // One mistake in a list of fonts shows in every text that uses the list. Browsers write
        // the list with different quotes and spaces.
        place: `fonts ${familiesOf(text.style.fontFamily).join(', ')} ${script}`,
        message: {
          id,
          params: params({
            ...{ role: text.role, text: text.text, language: language.code, script, ...values },
            example: LANGUAGES.find((item) => item.script === script)?.font,
          }),
        },
      });

    const [letter] = layout.missingLetters;
    if (letter) {
      const script = scriptOf(letter.codePointAt(0)!);
      const inScript = (char: string) =>
        /\p{L}/u.test(char) && scriptOf(char.codePointAt(0)!) === script;
      const lost = layout.missing.filter(inScript);
      const all = [...text.text].filter(inScript).length === lost.length;
      add('missing-glyphs.boxes', 'critical', script, { found: all ? undefined : list(lost) });
      continue;
    }
    const signs = layout.missing.filter((char) => !isKnown(char));
    if (signs.length > 0) {
      add('missing-glyphs.symbol', 'serious', 'Zyyy', { found: list(signs) });
      continue;
    }

    // Punctuation and marks without a letter are not worth a report about the font.
    const own = layout.pieces.filter(
      ({ script, start, end }) =>
        script === language.script && /\p{L}/u.test(text.text.slice(start, end)),
    );
    const strange = own.filter((piece) =>
      isStrange(piece, text.style.fontFamily, layout.webFamily),
    );
    if (strange.length === 0) continue;
    const family = layout.webFamily!;
    const used = strange[0]!.font?.family;
    const letters = strange.flatMap(({ start, end }) => [...text.text.slice(start, end)]);
    const found = list(letters.filter((char) => /\p{L}/u.test(char)));
    const waiting = letters.some((char) => layout.isWaiting(char.codePointAt(0)!));
    if (waiting) add('missing-glyphs.not-loaded', 'serious', language.script, { family, used });
    else if (strange.length === own.length) {
      add('missing-glyphs.fallback', 'minor', language.script, { family, used });
    } else add('missing-glyphs.mixed', 'serious', language.script, { family, used, found });
  }
  return problems;
};

const list = (chars: string[]) => [...new Set(chars)].slice(0, 8).join(' ');

/**
 * Whether a piece is in a font of the system although the page asked for a web font first. A
 * system font that the style sheet names is a choice, not an accident.
 */
function isStrange({ font }: TextPiece, families: string, webFamily: string | undefined) {
  if (!webFamily || font?.source === 'web') return false;
  const names = familiesOf(families).map((name) => name.toLowerCase());
  const web = names.indexOf(webFamily.toLowerCase());
  const chosen = names.some(
    (name, index) => name === font?.family.toLowerCase() || (isGeneric(name) && index < web),
  );
  return !chosen;
}
