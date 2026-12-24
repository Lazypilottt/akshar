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
  edges: Record<string, string>;
  roles: Record<string, string>;
  languages: Record<string, string>;
  scripts: Record<string, string>;
};

export type MessageId = keyof typeof en.findings;
export type FindingCatalog = {
  [Part in keyof typeof en]: Record<
    keyof (typeof en)[Part],
    Part extends 'findings' ? FindingText : string
  >;
};
