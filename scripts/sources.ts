/**
 * Where every pinned file comes from. Hashes live in data/manifest.json.
 *
 * All sources are official repositories, addressed by release tag:
 * - Unicode Character Database: unicode-org/unicodetools, tag of the final 18.0 release.
 *   In that tag the 18.0 files sit in the `dev` folder.
 * - Vowel spellings that browsers show with a dotted circle: harfbuzz/harfbuzz.
 * - CLDR: unicode-org/cldr-json.
 * - Noto fonts: notofonts/notofonts.github.io monthly release, and googlefonts/noto-emoji.
 * - Interface strings used for length calibration: the MediaWiki source tree.
 */
const RAW = 'https://raw.githubusercontent.com';

export const VERSIONS = {
  unicode: '18.0.0',
  harfbuzz: '15.2.0',
  cldr: '49.1.0',
  noto: 'noto-monthly-release-2026.12.01',
  emoji: 'v2.051',
  mediawiki: '1.46.0',
} as const;

const UNICODETOOLS = `${RAW}/unicode-org/unicodetools/final-18.0-20260916/unicodetools`;
const UCD = `${UNICODETOOLS}/data/ucd/dev`;
const CLDR = `${RAW}/unicode-org/cldr-json/${VERSIONS.cldr}/cldr-json`;
const NOTO = `${RAW}/notofonts/notofonts.github.io/${VERSIONS.noto}/fonts`;
const MEDIAWIKI = `${RAW}/wikimedia/mediawiki/${VERSIONS.mediawiki}`;

export interface Source {
  /** Path below data/cache. */
  path: string;
  url: string;
  licence: string;
}

const LANGUAGES = ['hi', 'mr', 'bn', 'as', 'pa', 'gu', 'or', 'ta', 'te', 'kn', 'ml', 'ur'];
const WITH_ENGLISH = ['en', ...LANGUAGES];

const FONTS = [
  'NotoSans',
  'NotoSansDevanagari',
  'NotoSansBengali',
  'NotoSansGurmukhi',
  'NotoSansGujarati',
  'NotoSansOriya',
  'NotoSansTamil',
  'NotoSansTelugu',
  'NotoSansKannada',
  'NotoSansMalayalam',
  'NotoNastaliqUrdu',
];

/** Serif companions stand in for the fonts a system falls back to when a web font fails. */
const FALLBACK_FONTS = [
  'NotoSerifDevanagari',
  'NotoSerifBengali',
  'NotoSerifGurmukhi',
  'NotoSerifGujarati',
  'NotoSerifOriya',
  'NotoSerifTamil',
  'NotoSerifTelugu',
  'NotoSerifKannada',
  'NotoSerifMalayalam',
  'NotoNaskhArabic',
];

const ucd = (name: string, from = `${UCD}/${name}`): Source => ({
  path: `ucd/${name.split('/').at(-1)}`,
  url: from,
  licence: 'Unicode-3.0',
});

const font = (family: string, style: string): Source => ({
  path: `fonts/${family}-${style}.ttf`,
  url: `${NOTO}/${family}/hinted/ttf/${family}-${style}.ttf`,
  licence: 'OFL-1.1',
});

export const SOURCES: Source[] = [
  ucd('auxiliary/GraphemeBreakProperty.txt'),
  ucd('auxiliary/GraphemeBreakTest.txt'),
  ucd('IndicSyllabicCategory.txt'),
  ucd('IndicPositionalCategory.txt'),
  ucd('Scripts.txt'),
  ucd('ScriptExtensions.txt'),
  ucd('PropertyValueAliases.txt'),
  ucd('DerivedCoreProperties.txt'),
  ucd('emoji/emoji-data.txt'),
  ucd('extracted/DerivedJoiningType.txt'),
  ucd('DoNotEmit.txt'),
  {
    path: 'harfbuzz/IndicShapingInvalidCluster.txt',
    url: `${RAW}/harfbuzz/harfbuzz/${VERSIONS.harfbuzz}/src/ms-use/IndicShapingInvalidCluster.txt`,
    licence: 'MIT',
  },
  // The rules of UAX #29 in machine-readable form, and word lists segmented by the consortium.
  ucd(
    'Segmenter-18.0.0.txt',
    `${UNICODETOOLS}/src/main/resources/org/unicode/tools/Segmenter-dev.txt`,
  ),
  ...['Bengali', 'Devanagari', 'Gujarati', 'Malayalam', 'Odia', 'Telugu'].map((script) =>
    ucd(
      `TestSegmenter-${script}.txt`,
      `${UNICODETOOLS}/src/test/resources/org/unicode/unittest/testData/TestSegmenter-${script}.txt`,
    ),
  ),
  {
    path: 'cldr/numberingSystems.json',
    url: `${CLDR}/cldr-core/supplemental/numberingSystems.json`,
    licence: 'Unicode-3.0',
  },
  ...WITH_ENGLISH.flatMap((lang) => [
    {
      path: `cldr/${lang}/numbers.json`,
      url: `${CLDR}/cldr-numbers-full/main/${lang}/numbers.json`,
      licence: 'Unicode-3.0',
    },
    {
      path: `cldr/${lang}/ca-gregorian.json`,
      url: `${CLDR}/cldr-dates-full/main/${lang}/ca-gregorian.json`,
      licence: 'Unicode-3.0',
    },
  ]),
  // India's own number formats, where they differ from the language's default.
  ...['bn-IN', 'ur-IN'].map((locale) => ({
    path: `cldr/${locale}/numbers.json`,
    url: `${CLDR}/cldr-numbers-full/main/${locale}/numbers.json`,
    licence: 'Unicode-3.0',
  })),
  ...FONTS.flatMap((family) => [font(family, 'Regular'), font(family, 'Bold')]),
  font('NotoSansMono', 'Regular'),
  // Arrows, ticks, stars and emoji. Phones have these fonts, whatever else they lack.
  font('NotoSansMath', 'Regular'),
  font('NotoSansSymbols', 'Regular'),
  font('NotoSansSymbols2', 'Regular'),
  {
    path: 'fonts/NotoColorEmoji.ttf',
    url: `${RAW}/googlefonts/noto-emoji/${VERSIONS.emoji}/fonts/NotoColorEmoji.ttf`,
    licence: 'OFL-1.1',
  },
  ...FALLBACK_FONTS.map((family) => font(family, 'Bold')),
  ...FALLBACK_FONTS.map((family) => font(family, 'Regular')),
  ...WITH_ENGLISH.map((lang) => ({
    path: `corpus/mediawiki/${lang}.json`,
    url: `${MEDIAWIKI}/languages/i18n/${lang}.json`,
    licence: 'GPL-2.0-or-later',
  })),
];
