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

## What these numbers do not say

The bugs were planted by the people who wrote the checkers, one per kind and language, in a
small and tidy app. The numbers show that the checkers do what they are meant to do. They do
not show how many bugs Akshar finds, or how often it is wrong, in other apps.
