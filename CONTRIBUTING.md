# Contributing

Bug reports, corrections by people who read the languages, and code are welcome.

## What helps most

- **Reading the languages.** The Hindi and Tamil texts of the report, and all translations of the demo shop, are
  drafts that no fluent reader has checked yet. The files are in `apps/viewer/src/i18n`,
  `packages/checkers/src/messages` and `apps/bugbazaar/src/messages`.
- **False alarms.** If Akshar reports something that is right, open an issue with the text, the language, the font and the
  sentence from the report.
- **Bugs that it misses.** A small page that shows the bug is worth more than a long description.

Please do not post the texts or pictures of an app that is not yours, unless they are public.

## Set up

You need Node.js 22.23 or newer and pnpm 10.

```bash
pnpm install && pnpm fetch-data && pnpm exec playwright install chromium firefox webkit
```

```bash
pnpm build
```

## Where things are

| Folder              | What it holds                                                                 |
| ------------------- | ----------------------------------------------------------------------------- |
| `packages/script`   | Syllables, scripts, fonts, numbers and dates. No browser needed.              |
| `packages/capture`  | Opens an app in browsers and records its screens. Also the format of the data |
| `packages/checkers` | One checker for each kind of bug, and the texts of the findings               |
| `packages/pseudo`   | Makes stress text                                                             |
| `packages/fixer`    | Asks for shorter translations and measures them                               |
| `packages/cli`      | The command `akshar`                                                          |
| `apps/viewer`       | The report                                                                    |
| `apps/bugbazaar`    | The demo shop with planted bugs                                               |
| `apps/docs`         | The website                                                                   |
| `action`            | The GitHub Action                                                             |

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test
```

These take a few minutes. The tests of the browsers' own code need all three browsers. CI also runs:

| Command                                         | What it checks                                                 |
| ----------------------------------------------- | -------------------------------------------------------------- |
| `pnpm gen:check`                                | The generated files fit the pinned data                        |
| `pnpm sample-report`, then `pnpm build:stories` | Makes the reports and the components for the next two          |
| `pnpm test:stories`                             | Pictures and accessibility of each component                   |
| `pnpm test:viewer`                              | The report in a browser                                        |
| `pnpm test:bugbazaar`                           | The demo shop, and that each planted bug is where it should be |
| `pnpm test:self`                                | Akshar checks its own report in Hindi and Tamil                |
| `pnpm build:docs`, then `pnpm test:docs`        | The website: links, accessibility and layout                   |

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) has the exact order.

When a picture changes on purpose, run the same command with `--update-snapshots=changed`, and look at each new
picture before you commit it.

The recording in the README is made by `scripts/record.ts`, and the pictures in `docs/screenshots` by
`scripts/screenshots.ts` and `scripts/shoot.ts`. The top of each file says how to run it.

## A change to a checker

Every checker has a list of planted bugs that it has to find, and a copy of the shop without bugs where it must
find nothing. After a change, capture the shop again and compare. [How accuracy is measured](docs/accuracy.md)
explains the numbers. A new rule needs a planted bug or a test that fails without it.

The text of a finding names the element, the language, the cause and the fix. It is written in plain words, in
English, Hindi and Tamil.

## Rules

- TypeScript is strict. Prettier and ESLint decide about the style.
- Styles use the tokens in `apps/viewer/src/design/tokens.css`, and no raw sizes or colours.
- Data from Unicode and CLDR is downloaded by `pnpm fetch-data` and never edited by hand.
- Text is laid out with HarfBuzz. Rules about syllables name the part of the Unicode standard that they follow.
- Capture only apps that are yours or that you may test.

## Commits

One commit for one piece of work, with a short sentence that starts with a verb: “Keep numbers and their unit on
one line”. Every commit passes the checks.
