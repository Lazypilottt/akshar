# Accuracy

BugBazaar, the demo shop in this repository, has 120 bugs that are there on purpose: ten per
language, one for each kind. They are listed in
[`apps/bugbazaar/planted.yaml`](../apps/bugbazaar/planted.yaml). `akshar eval` compares the
findings of a run with that list.

- **Recall**: how many of the planted bugs were found.
- **Precision**: how many of the findings are planted bugs. Every other finding counts as a
  false alarm, also when it stands at the right place but names the wrong kind of bug.

```bash
pnpm build
pnpm akshar run --config apps/bugbazaar/akshar.config.ts
pnpm akshar eval --planted apps/bugbazaar/planted.yaml --run apps/bugbazaar/.akshar/run
```

CI runs the same commands and fails below 95 %. It does the same with stress text, on one
viewport.

## Results

Chromium, 12 screens, 12 languages and English, 3 viewports and one more with the fonts of a
low-end Android phone.

| Kind of bug     | Planted | Found | False alarms |  Recall | Precision |
| --------------- | ------: | ----: | -----------: | ------: | --------: |
| overflow        |      12 |    12 |            0 | 100.0 % |   100.0 % |
| clipping        |      12 |    12 |            0 | 100.0 % |   100.0 % |
| shaping         |      12 |    12 |            0 | 100.0 % |   100.0 % |
| missing-glyphs  |      12 |    12 |            0 | 100.0 % |   100.0 % |
| cut-syllable    |      12 |    12 |            0 | 100.0 % |   100.0 % |
| broken-syllable |      12 |    12 |            0 | 100.0 % |   100.0 % |
| untranslated    |      12 |    12 |            0 | 100.0 % |   100.0 % |
| format          |      12 |    12 |            0 | 100.0 % |   100.0 % |
| all             |      96 |    96 |            0 | 100.0 % |   100.0 % |

Of the other 24 planted bugs, 12 have no checker yet, and 12 show only in stress text.

The same shop without planted bugs (`pnpm --filter @akshar/bugbazaar build:fixed`) gives no
finding on all 624 screens. The rules for marks without a letter and for wrongly typed vowels
were also run on 255,144 words of real translations, and gave no false alarm there.

## Firefox and WebKit

The same list, on the phone viewport only. The 4 bugs that need the fonts of a low-end phone are not
part of this. `akshar eval` scores every browser on its own.

| Browser     | Planted | Found | False alarms |  Recall | Precision |
| ----------- | ------: | ----: | -----------: | ------: | --------: |
| Firefox 155 |      92 |    92 |            0 | 100.0 % |   100.0 % |
| WebKit 26.6 |      92 |    92 |            0 | 100.0 % |   100.0 % |

The shop without planted bugs, with stress text in all languages, gives no finding in either.

## Stress text

`akshar run --pseudo` opens only the English shop and replaces its texts. The CSS and font mistakes
of all languages are in the English shop, too, but nobody can see them there. Mistakes in the
translations and in the code that shortens or formats text cannot show in stress text. The same
screens and viewports as above:

| Kind of bug    | Planted | Found | False alarms |  Recall | Precision |
| -------------- | ------: | ----: | -----------: | ------: | --------: |
| clipping       |      12 |    12 |            0 | 100.0 % |   100.0 % |
| shaping        |       5 |     5 |            0 | 100.0 % |   100.0 % |
| missing-glyphs |       9 |     9 |            0 | 100.0 % |   100.0 % |
| length-risk    |      24 |    24 |            0 | 100.0 % |   100.0 % |
| all            |      50 |    50 |            0 | 100.0 % |   100.0 % |

Twelve of the 24 boxes in the last kind are too narrow for the real translations. The other twelve
have just enough room for the translations of this shop. One of them was missed at first, because
stress text needed only 1 px more than the box had. That box is 4 px narrower now. Two more findings
stand at the place of a planted bug and come from the same mistake: a button with a fixed width also
cuts tall Urdu letters, and a font that does not join letters makes a line longer. The list names
them as side effects, so they do not count.

The shop without planted bugs gives no finding with stress text on all 624 screens.

How wide stress text is comes from 2,513 interface texts of MediaWiki and their translations, per
language and per length of the English text. The ratios are in
[`data/expansion.json`](../data/expansion.json). Examples for English texts of 11 to 20 characters:

| Language  | Usual width | One in ten is wider than |
| --------- | ----------: | -----------------------: |
| Hindi     |        80 % |                    115 % |
| Bengali   |       108 % |                    152 % |
| Tamil     |       168 % |                    246 % |
| Malayalam |       170 % |                    243 % |
| Urdu      |        81 % |                    126 % |

The tests measure stress text with HarfBuzz. It is within 5 % of the wanted width for all texts of
the shop, except for very short ones, where one syllable is the smallest step.

## Letters that are cut off

To know whether a box cuts letters off, Akshar lays the text out again with HarfBuzz and the font
that the browser used. When the font is not known, it uses the usual reach of the script's letters.
This table compares both with the truth, taken from the pixels of 720 boxes with texts of the shop in
twelve languages. About 170 of them cut more than 1 px off.

| Browser  | How                       | Precision |  Recall | Mean error | Largest error |
| -------- | ------------------------- | --------: | ------: | ---------: | ------------: |
| Chromium | Usual reach of the script |    55.5 % |  99.4 % |    1.40 px |       19.8 px |
| Chromium | Reach of these letters    |    94.3 % |  98.8 % |    0.09 px |        0.8 px |
| Firefox  | Usual reach of the script |    53.5 % | 100.0 % |    1.52 px |       19.9 px |
| Firefox  | Reach of these letters    |    98.3 % | 100.0 % |    0.06 px |        0.7 px |
| WebKit   | Usual reach of the script |    51.7 % | 100.0 % |    1.70 px |       19.9 px |
| WebKit   | Reach of these letters    |    95.0 % | 100.0 % |    0.31 px |       24.2 px |

The few wrong answers of the second way in Chromium and Firefox are cuts that are very close to 1 px.
In WebKit the large errors are all in Urdu. WebKit on Linux does not raise the letters of Nastaliq as
the font asks, and as HarfBuzz and the other two browsers do. In the other scripts its error is
0.8 px at most.

`pnpm exec tsx scripts/measure-clipping.ts firefox` measures one browser again in 20 seconds.

## Where a shortened text ends

When the browser shortens a text with "…", Akshar has to know the last visible character. Each
browser has its own way. Chromium hides letters that have not enough room. Firefox hides whole
grapheme clusters and may paint half a letter. WebKit names the first character of the last visible
letter. The result was compared with what the browsers paint:

| Browser  | Shortened texts | Right | Stopped inside a syllable |
| -------- | --------------: | ----: | ------------------------: |
| Chromium |           1,295 | 1,295 |                        41 |
| Firefox  |           1,289 | 1,288 |                        38 |
| WebKit   |           1,298 | 1,298 |                        19 |

`pnpm exec tsx scripts/measure-ellipsis.ts firefox` measures one browser again in 10 seconds.

## What these numbers do not say

The bugs were planted by the people who wrote the checkers, one per kind and language, in a
small and tidy app. The numbers show that the checkers do what they are meant to do. They do
not show how many bugs Akshar finds, or how often it is wrong, in other apps.
