/**
 * The pages of the site in reading order. The menu, the search and the links at the end use this. The
 * kinds of bugs have the same names as in the report.
 */
export interface PageInfo {
  /** Address below the root, and name of the file in src/content. */
  id: string;
  /** Short name in the menu. */
  name: string;
  /** For search engines. */
  description: string;
  /** For pages that are a file of the repository, which GitHub shows as well. */
  file?: string;
}

export const REPOSITORY = 'https://github.com/Lazypilottt/akshar';

export const SECTIONS: { name: string; pages: PageInfo[] }[] = [
  {
    name: 'Start',
    pages: [
      {
        id: 'quick-start',
        name: 'Quick start',
        description: 'Install Akshar, check the demo shop, and then your own app.',
      },
      {
        id: 'configuration',
        name: 'Configuration',
        description: 'Every setting of akshar.config.mjs, with examples.',
      },
      {
        id: 'low-end-phones',
        name: 'Phones with few fonts',
        description: 'How to see where a phone without fonts for a language shows empty boxes.',
        file: 'docs/low-end-phones.md',
      },
    ],
  },
  {
    name: 'What it finds',
    pages: [
      {
        id: 'bugs',
        name: 'Ten kinds of bugs',
        description: 'The ten kinds of layout and script bugs that Akshar looks for.',
      },
      {
        id: 'bugs/overflow',
        name: 'Text too wide',
        description: 'Text that is cut off, shortened with an ellipsis, or outside its box.',
      },
      {
        id: 'bugs/clipping',
        name: 'Cut off at the top or bottom',
        description: 'Letters, vowel signs and lines that are cut off at the top or bottom.',
      },
      {
        id: 'bugs/shaping',
        name: 'Broken shaping',
        description: 'Dotted circles, conjuncts that fall apart, and letters from old encodings.',
      },
      {
        id: 'bugs/missing-glyphs',
        name: 'Missing glyphs',
        description: 'Characters that the font of the app does not have, and boxes in their place.',
      },
      {
        id: 'bugs/cut-syllable',
        name: 'Cut inside a syllable',
        description: 'Text that is shortened in the middle of a syllable.',
      },
      {
        id: 'bugs/broken-syllable',
        name: 'Line break inside a syllable',
        description: 'Lines that break in the middle of a syllable.',
      },
      {
        id: 'bugs/untranslated',
        name: 'Not translated',
        description: 'English left in a translated screen, the wrong script, or a mix of scripts.',
      },
      {
        id: 'bugs/format',
        name: 'Number or date format',
        description: 'Numbers without lakhs, dates in the US order, and mixed digits.',
      },
      {
        id: 'bugs/concatenated',
        name: 'Glued sentence',
        description: 'Sentences that the code puts together from pieces, and missing plural forms.',
      },
      {
        id: 'bugs/length-risk',
        name: 'No room for longer text',
        description: 'Places that are too small for longer texts, found before translations exist.',
      },
    ],
  },
  {
    name: 'How it works',
    pages: [
      {
        id: 'script',
        name: 'The script engine',
        description: 'The library that splits syllables, joins letters and checks numbers.',
      },
      {
        id: 'segmentation',
        name: 'Syllables',
        description: 'The rules for syllables in ten scripts, and what browsers do.',
        file: 'docs/segmentation.md',
      },
      {
        id: 'accuracy',
        name: 'Accuracy',
        description:
          'How many bugs Akshar finds, how often it is wrong, and how that was measured.',
        file: 'docs/accuracy.md',
      },
    ],
  },
  {
    name: 'Project',
    pages: [
      {
        id: 'contributing',
        name: 'Contributing',
        description: 'How to set up the repository, run the checks and send a change.',
        file: 'CONTRIBUTING.md',
      },
    ],
  },
];

export const PAGES = SECTIONS.flatMap(({ name, pages }) =>
  pages.map((page) => ({ ...page, section: name })),
);
