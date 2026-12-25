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

CI runs the same commands and fails below 95 %.

## Results

Chromium, 12 screens, 12 languages and English, 3 viewports and one more with the fonts of a
low-end Android phone.

| Kind of bug  | Planted | Found | False alarms |  Recall | Precision |
| ------------ | ------: | ----: | -----------: | ------: | --------: |
| overflow     |      12 |    12 |            0 | 100.0 % |   100.0 % |
| clipping     |      12 |    12 |            0 | 100.0 % |   100.0 % |
| untranslated |      12 |    12 |            0 | 100.0 % |   100.0 % |
| format       |      12 |    12 |            0 | 100.0 % |   100.0 % |
| all          |      48 |    48 |            0 | 100.0 % |   100.0 % |

The other 72 planted bugs belong to kinds that have no checker yet.

## Letters that are cut off

To know whether a box cuts letters off, Akshar lays the text out again with HarfBuzz and the font
that the browser used. Before that, it used the usual reach of each script's letters. This table
compares both with the truth, taken from the pixels of 720 boxes with texts of the shop in twelve
languages. 174 of them cut more than 1 px off.

| How                       | Precision |  Recall | Mean error | Largest error |
| ------------------------- | --------: | ------: | ---------: | ------------: |
| Usual reach of the script |    60.8 % | 100.0 % |    1.29 px |       19.8 px |
| Reach of these letters    |    95.6 % |  98.9 % |    0.09 px |        0.8 px |

The largest errors of the first way are in Urdu. The few wrong answers of the second way are cuts
that are very close to 1 px. When the font is not known, the first way is still used.

`pnpm exec tsx scripts/measure-clipping.ts` measures it again in 20 seconds. The score on the
planted bugs above did not change, because it was complete before.

## What these numbers do not say

The bugs were planted by the people who wrote the checkers, one per kind and language, in a
small and tidy app. The numbers show that the checkers do what they are meant to do. They do
not show how many bugs Akshar finds, or how often it is wrong, in other apps.
