/**
 * What the report says about each finding. A part in square brackets is left out when one of its
 * values is not known. `title`, `cause` and `fix` together name the element, the language, the
 * cause and the fix.
 */
export interface FindingText {
  title: string;
  cause: string;
  fix: string;
}

export const en = {
  findings: {
    'overflow.cut': {
      title: '{role} “{text}” is cut off',
      cause:
        'The {language} text is {need} px wide, but only {room} px are visible.[ English is {english} px wide.]',
      fix: 'Use min-width instead of a fixed width on {place}, or let the text wrap.',
    },
    'overflow.ellipsis': {
      title: '{role} “{text}” ends in “…”',
      cause:
        'The {language} text is {need} px wide, but there is room for {room} px. “{hidden}” is not shown.[ English is {english} px wide.]',
      fix: 'Give {place} more room, let the text wrap, or use a shorter translation.',
    },
    'overflow.clamped': {
      title: '{role} “{text}” ends in “…”',
      cause:
        'The {language} text needs {lines} lines, but is limited to {visible}. “{hidden}” is not shown.[ English needs {englishLines}.]',
      fix: 'Allow more lines on {place}, or use a shorter translation.',
    },
    'overflow.spill': {
      title: '{role} “{text}” runs over its box',
      cause:
        'The {language} text is {need} px wide, but the box has room for {room} px.[ English is {english} px wide.]',
      fix: 'Use min-width instead of a fixed width on {place}, or let the text wrap.',
    },
    'overflow.page': {
      title: '{role} “{text}” is wider than the screen',
      cause:
        'The {language} text ends {over} px past the edge of the {room} px wide screen, so the page scrolls sideways.',
      fix: 'Let the text wrap, and check that {place} can get narrower than its content.',
    },
    'length-risk.width': {
      title: '{role} “{text}” has too little room for {language}',
      cause:
        'There is room for {room} px.[ English needs {english} px.] A usual {language} translation of this text needs about {usual} px, and one in ten needs more than {need} px.',
      fix: 'Use min-width instead of a fixed width on {place}, or let the text wrap.',
    },
    'length-risk.lines': {
      title: '{role} “{text}” has too few lines for {language}',
      cause:
        'The box shows {visible} lines.[ English needs {englishLines}.] One in ten {language} translations of this text needs {lines} or more.',
      fix: 'Allow more lines on {place}.',
    },
    'length-risk.page': {
      title: '{role} “{text}” can get wider than the screen in {language}',
      cause:
        'A long {language} translation ends {over} px past the edge of the {room} px wide screen, so the page scrolls sideways.',
      fix: 'Let the text wrap, and check that {place} can get narrower than its content.',
    },
    'clipping.lines': {
      title: '{role} “{text}” loses part of its text',
      cause:
        'The {language} text needs {lines} lines, but the box shows only {visible}.[ English needs {englishLines}.]',
      fix: 'Use min-height instead of a fixed height on {place}.',
    },
    'clipping.line-height': {
      title: '{role} “{text}” is cut off {edge}',
      cause:
        'Letters and marks in {language} reach {cut} px past the visible area. The line height is only {lineHeight} px at a font size of {fontSize} px.',
      fix: 'Use a line height of at least {minimum} on {place}.',
    },
    'clipping.height': {
      title: '{role} “{text}” is cut off {edge}',
      cause:
        'Letters and marks in {language} reach {cut} px past the visible area, which is {room} px high.',
      fix: 'Use min-height instead of a fixed height on {place}.',
    },
    'clipping.spill': {
      title: '{role} “{text}” runs over the bottom of its box',
      cause:
        'The {language} text needs {need} px in height, but the box is {room} px high.[ English needs {english} px.]',
      fix: 'Use min-height instead of a fixed height on {place}.',
    },
    'clipping.touching': {
      title: 'The lines of “{text}” touch each other',
      cause:
        'The line height is {lineHeight} px. {language} needs about {need} px at this font size, so that marks do not run into the next line.',
      fix: 'Use a line height of at least {minimum} for {language}.',
    },
    'shaping.loose-mark': {
      title: '{role} “{text}” shows a dotted circle',
      cause:
        'The sign “{sign}” ({code}) stands where no letter can take it, so browsers draw a dotted circle under it.',
      fix: 'Put “{sign}” right after its letter[ in {key}], without a space. Texts from old, non-Unicode fonts often have the sign before the letter.',
    },
    'shaping.vowel': {
      title: '{role} “{text}” shows a dotted circle',
      cause:
        'The vowel “{right}” is typed as two characters, a letter and a sign. Chrome and Firefox draw a dotted circle between them.',
      fix: 'Write “{right}” as one letter in place of “{typed}”[ in {key}].',
    },
    'shaping.font-rules': {
      title: 'The letters of “{text}” do not join',
      cause:
        'The font {family} has {script} letters, but lost the rules that join them. Conjuncts fall apart.',
      fix: 'Use the complete font file. If a tool makes the file smaller, let it keep the tables GSUB and GPOS.',
    },
    'shaping.letter-forms': {
      title: '{role} “{text}” is stored as separate letter shapes',
      cause:
        'The text has characters for fixed shapes, such as “{found}”, as in text copied from a PDF. They do not join, and search and screen readers do not know them.',
      fix: 'Write “{right}”[ in {key}]. Unicode normalization (NFKC) turns the shapes into letters.',
    },
    // The first font draws them. Many web fonts have an empty sign for letters that they do not have.
    'missing-glyphs.boxes': {
      title: '{role} “{text}” shows boxes or gaps in place of letters',
      cause: 'No font on this device has the {script} letters[ {found}] of this text.',
      fix: 'Load a web font for {script}[, for example {example}]. Do not rely on the fonts of the device.',
    },
    'missing-glyphs.symbol': {
      title: '{role} “{text}” shows a box in place of a character',
      cause: 'No font on this device has {found}.',
      fix: 'Use a font that has the character, or an image.',
    },
    'missing-glyphs.not-loaded': {
      title: 'A font for “{text}” did not load',
      cause:
        'The page has a font file of {family} for {script}, but the browser did not get it.[ The text is in {used} instead.]',
      fix: 'Check the address of the font file in the @font-face rule.',
    },
    'missing-glyphs.fallback': {
      title: '{role} “{text}” is not in the font of the design',
      cause:
        'The font {family} has no {script} letters, so the browser takes any other font[, here {used}]. A device without one shows boxes or gaps.',
      fix: 'Name a web font for {script} after {family}[, for example {example}].',
    },
    'missing-glyphs.mixed': {
      title: '{role} “{text}” is in two different fonts',
      cause: 'The font {family} lacks {found}, so parts of the text are in another font[: {used}].',
      fix: 'Use a font file with all {script} letters. If a tool makes the file smaller, let it keep the whole script.',
    },
    'cut-syllable.code': {
      title: '{role} “{text}” is cut in the middle of a syllable',
      cause:
        'The app shortens the text after a number of characters. Only “{shown}” is left[ of “{syllable}”, which belongs together].',
      fix: 'Shorten the text between two words, or let CSS do it with text-overflow: ellipsis.',
    },
    'cut-syllable.browser': {
      title: '{role} “{text}” is cut in the middle of a syllable',
      cause:
        'There is room for {room} px. The browser stops inside “{syllable}”, which belongs together, and shows only “{shown}” of it.',
      fix: 'Give {place} more room, let the text wrap, or use a shorter translation.',
    },
    'broken-syllable.code': {
      title: '{role} “{text}” has a line break inside a syllable',
      cause:
        'A line break in the text parts “{syllable}” into “{shown}” and “{rest}”, which belong together.',
      fix: 'Do not break the text after a number of characters. Let the browser wrap it between words.',
    },
    'broken-syllable.break-all': {
      title: '{role} “{text}” has a line break inside a syllable',
      cause: 'The browser may break lines everywhere, and does so inside “{syllable}”.',
      fix: 'Remove word-break: break-all from {place}.',
    },
    'broken-syllable.narrow': {
      title: '{role} “{text}” has a line break inside a syllable',
      cause:
        'A word is wider than its box, so the browser breaks it inside “{syllable}”, which belongs together.',
      fix: 'Give {place} more room, or use a smaller font size.',
    },
    'untranslated.source': {
      title: '{role} “{text}” is not translated',
      cause: 'The {language} screen shows the same text as the English one.',
      fix: 'Add the {language} translation[ of {key}]. If the text must stay as it is, add it to allowWords.',
    },
    'untranslated.latin': {
      title: '{role} “{text}” is in Latin letters',
      cause: '{language} is written in the {script} script, but this text has no {script} letters.',
      fix: 'Check the {language} translation[ of {key}]. If the text must stay as it is, add it to allowWords.',
    },
    'untranslated.script': {
      title: '{role} “{text}” is in the wrong script',
      cause: 'The text is in {foundScript} letters, but {language} is written in {script}.',
      fix: 'Check which translation is loaded[ for {key}].',
    },
    'untranslated.mixed': {
      title: '{role} “{text}” mixes two scripts',
      cause: 'These words are not in the {script} script that {language} uses: {words}.',
      fix: 'Translate them[ in {key}]. If they are names, add them to allowWords.',
    },
    'format.mixed-digits': {
      title: '{role} “{text}” mixes two kinds of digits',
      cause: 'The {language} number {found} has digits of two scripts.',
      fix: 'Write {expected}. Format the whole number in one step, with one numbering system.',
    },
    'format.foreign-digits': {
      title: '{role} “{text}” has digits of another script',
      cause: '{language} does not use the digits in {found}.',
      fix: 'Write {expected}.',
    },
    'format.grouping': {
      title: '{role} “{text}” is not grouped in lakhs',
      cause: 'The number is written {found}. {language} in India groups it as {expected}.',
      fix: 'Format the number for India, for example with Intl.NumberFormat and the locale {locale}.',
    },
    'format.symbol-after': {
      title: '{role} “{text}” has the rupee sign after the amount',
      cause: 'The amount is written {found}. {language} in India puts the sign first.',
      fix: 'Write {expected}. Format amounts as a currency instead of adding the sign by hand.',
    },
    'format.date-order': {
      title: '{role} “{text}” has the month before the day',
      cause: 'The date is written {found}. {language} puts the day first.',
      fix: 'Write {expected}. Format the date for the locale {locale}.',
    },
    'format.date-iso': {
      title: '{role} “{text}” shows a date the way computers store it',
      cause: 'The date is written {found}, which is not how dates are written in {language}.',
      fix: 'Write {expected}. Format the date for the locale {locale}.',
    },
    'format.english-month': {
      title: '{role} “{text}” has an English month name',
      cause: 'The date has {found} in it, in a {language} text.',
      fix: 'Write {expected}. Format the date for the locale {locale}.',
    },
    'concatenated.open': {
      title: '[{role} ]“{text}” is glued together from pieces',
      cause:
        'The code joins {pieces}. “{piece}” needs the words after it, but other languages put them somewhere else.',
      fix: 'Write one message, so that translators can move its parts: {whole}',
    },
    'concatenated.continues': {
      title: '[{role} ]“{text}” is glued together from pieces',
      cause:
        'The code joins {pieces}. “{piece}” goes on with a sentence that another message or value starts, so translators cannot change the order.',
      fix: 'Write one message, so that translators can move its parts: {whole}',
    },
    'concatenated.ending': {
      title: '[{role} ]“{text}” is glued together from pieces',
      cause:
        'The code joins {pieces}. “{piece}” is only the end of a word or a sentence. Other languages change the whole word, or need nothing there.',
      fix: 'Write one message with the whole words: {whole}',
    },
    'concatenated.space': {
      title: '[{role} ]“{text}” is glued together from pieces',
      cause:
        'The code joins {pieces}. “{piece}” begins or ends with a space, because it is only a piece of a text.',
      fix: 'Write one message, so that translators can move its parts: {whole}',
    },
    'concatenated.words': {
      title: '[{role} ]“{text}” is glued together from pieces',
      cause:
        'The code joins {pieces}. “{piece}” stands in the code, so translators cannot reach it, and cannot change the order.',
      fix: 'Write one message for the whole text: {whole}',
    },
    'concatenated.order': {
      title: '[{role} ]“{text}” is put together in the code',
      cause:
        'The code joins {pieces}. The order is fixed there, but other languages may need another.',
      fix: 'Write one message, so that translators can move its parts: {whole}',
    },
    'concatenated.label': {
      title: '[{role} ]“{text}” is put together in the code',
      cause:
        'The code joins {pieces}. Translators cannot change the order, or the signs between the parts.',
      fix: 'Write one message, so that translators can move its parts: {whole}',
    },
    'concatenated.plural': {
      title: '[{role} ]“{text}” has the same words for one and for many',
      cause:
        'The message {key} says “{noun}” also when {count} is 1, so translators do not see that the words can change with the number.',
      fix: 'Use a plural rule: {whole}',
    },
    'concatenated.gender': {
      title: '[{role} ]“{text}” puts a gender into the text as it is',
      cause:
        'The message {key} contains {value}. In most Indian languages the gender changes other words, too.',
      fix: 'Use a select rule with a whole sentence for each: {whole}',
    },
    'concatenated.fragment': {
      title: '“{text}” is only a piece of a text',
      cause:
        'The message {key} begins or ends with a space, so the code puts something next to it.',
      fix: 'Write the whole text as one message, with placeholders for what changes.',
    },
    'concatenated.pieces': {
      title: 'The sentence “{text}” is split over several messages',
      cause: 'These messages, from {key} on, continue each other: {pieces}.',
      fix: 'Write the whole sentence as one message, with placeholders for what changes.',
    },
    'concatenated.form': {
      title: 'A plural form of {key} is missing in {language}',
      cause: 'Where {names} is missing, i18next shows the text of another language, or the key.',
      fix: 'Add {names} to the {language} translation.',
    },
  },
  css: {
    'css.width':
      'The box has a fixed width of {width} px. With min-width it keeps that size for short texts and grows with longer ones. The text wraps when there is no more room.',
    'css.max-width':
      'The box may be no wider than {width} px. This gives it all the width there is, and lets the text wrap when that is not enough.',
    'css.wrap': 'The text may not wrap. This lets it take another line.',
    'css.lines': 'This shows up to {lines} lines instead of {visible}.',
    'css.height':
      'The box has a fixed height[ of {height} px]. With min-height it keeps that size for short texts and grows with longer ones.',
    'css.max-height': 'The box may be no higher than {height} px. This lets it grow with the text.',
    'css.line-height':
      'The marks of {language} need a line height of {minimum} here.[ The rule is only for {only}, so other languages stay as they are.]',
    'css.font': 'Letters that {family} does not have come from {font}, and not from the device.',
    'css.font-first':
      '{family} has {script} letters, but not the rules that join them, so {font} has to come first.',
    'css.font-page': 'The page already loads {font} for other texts.',
    'css.font-load': 'The page does not load {font} yet. It also needs an @font-face rule for it.',
    'css.break': 'Words stay whole, unless one is wider than a whole line.',
    'css.word': 'This makes the box at least as wide as its longest word.',
  },
  edges: {
    top: 'at the top',
    bottom: 'at the bottom',
    both: 'at the top and bottom',
  },
  roles: {
    heading: 'Heading',
    button: 'Button',
    link: 'Link',
    label: 'Label',
    field: 'Field',
    item: 'List item',
    text: 'Text',
  },
  languages: {
    en: 'English',
    hi: 'Hindi',
    mr: 'Marathi',
    bn: 'Bengali',
    as: 'Assamese',
    pa: 'Punjabi',
    gu: 'Gujarati',
    or: 'Odia',
    ta: 'Tamil',
    te: 'Telugu',
    kn: 'Kannada',
    ml: 'Malayalam',
    ur: 'Urdu',
  },
  scripts: {
    Latn: 'Latin',
    Deva: 'Devanagari',
    Beng: 'Bengali',
    Guru: 'Gurmukhi',
    Gujr: 'Gujarati',
    Orya: 'Odia',
    Taml: 'Tamil',
    Telu: 'Telugu',
    Knda: 'Kannada',
    Mlym: 'Malayalam',
    Arab: 'Arabic',
  },
} as const satisfies {
  findings: Record<string, FindingText>;
  css: Record<string, string>;
  edges: Record<string, string>;
  roles: Record<string, string>;
  languages: Record<string, string>;
  scripts: Record<string, string>;
};

export type MessageId = keyof typeof en.findings;
/** Why a rule for the style sheet helps. */
export type ReasonId = keyof typeof en.css;
export type FindingCatalog = {
  [Part in keyof typeof en]: Record<
    keyof (typeof en)[Part],
    Part extends 'findings' ? FindingText : string
  >;
} & {
  /** The name of a language or script as it stands before a noun, where that is another word. */
  beforeNoun?: (name: string) => string;
};
