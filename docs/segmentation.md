# Syllables

Akshar needs to know where a text may be parted. In Indian scripts that is not between any two
characters: क्ष or ந்தி are single units to a reader. Two checkers use these units, the one for
shortened text and the one for broken lines.

## The rules

1. Grapheme clusters as in [UAX #29](https://www.unicode.org/reports/tr29/) of Unicode 18. The
   code passes the complete test file of Unicode, `GraphemeBreakTest.txt`.
2. On top of that, orthographic syllables as the W3C defines them in the
   [Indic Layout Requirements](https://www.w3.org/TR/ilreq/): a vowel with its marks, or
   consonants joined by viramas with a vowel sign and marks.

Rule GB9c of UAX #29 already keeps conjuncts whole in Devanagari, Bengali, Gujarati, Odia, Telugu
and Malayalam. Akshar adds:

| Script           | Added rule                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Gurmukhi         | A virama joins the next consonant.                                                                                                           |
| Kannada          | A virama joins the next consonant. After ra it does so even with a joiner. Jihvamuliya and upadhmaniya stay with the letter below them.      |
| Tamil            | The pulli does not join, so a text may be parted after it. Only க்ஷ, ஸ்ரீ and ஶ்ரீ stay whole.                                                    |
| Malayalam        | Chillu letters in their old spelling, consonant, virama and joiner, end a syllable like the new ones.                                        |
| Bengali          | The same for the old spelling of khanda ta.                                                                                                  |
| Arabic, for Urdu | There are no syllables. The unit is a run of joined letters, such as ہند in ہندوستان. Lam and alef, which form one shape, are always in one. |

## How it was checked

- The complete test file of Unicode, and the word lists for six scripts that the Unicode
  consortium keeps for its own tests. Two entries that are commented out there are skipped.
- A list of tricky cases for each script in
  [`packages/script/test/syllables`](../packages/script/test/syllables). **No fluent reader has
  confirmed these lists yet.**
- A comparison with HarfBuzz, the library that joins letters in browsers. A word was drawn once
  as a whole and once syllable by syllable. The shapes were the same for all words in the table
  below except two in Punjabi, where a mark moves to make room for the next letter. For
  Bengali and Assamese, whose vowel signs have another shape at the start of a word, this was
  taken into account.

## What browsers do

`Intl.Segmenter` in browsers knows grapheme clusters only. This table compares it with Akshar for
every different word in the MediaWiki translations. The example is from Chromium.

<!-- table -->
<!-- end -->

- Gurmukhi and Kannada: browsers part conjuncts after the virama.
- Bengali and Malayalam: since Unicode 18, a virama joins the next consonant whatever stands
  before it. The browsers still have the older rule, which asks for a consonant.
- Tamil: these translations do not contain க்ஷ or ஸ்ரீ. Browsers part both after the pulli.
- Urdu: browsers treat every letter as a unit, because Unicode has no rule for joined letters.

`pnpm exec tsx scripts/compare-segmenters.ts` measures the table again.
