# Progress

One entry per finished part, oldest first. The lists at the end say what is waiting on a
person, what is blocked, and ideas that were not built.

## 1. Scaffold, CI and pinned data

**Built.** A pnpm monorepo with strict TypeScript, ESLint (with jsx-a11y), Prettier, Vitest
and Changesets. `scripts/fetch-data.ts` downloads 79 files and checks each one against
`data/manifest.json`. `scripts/gen-unicode.ts` and `scripts/gen-cldr.ts` turn the Unicode
18.0 and CLDR 49.1 files into small tables. `data/languages.json` lists the 12 languages.

**Try it.** `pnpm install`, `pnpm fetch-data`, `pnpm akshar --help`.

**Tested.** Lint, types and 15 unit tests pass. A second `pnpm fetch-data` finds every hash
unchanged and downloads nothing.

**Choices.**

- The Unicode files come from the consortium's own GitHub repository at the release tag of
  18.0, because unicode.org was not reachable from the build machine.
- ESLint stays on version 9 because eslint-plugin-jsx-a11y does not support 10 yet.
- TypeScript stays on 6.0 because typescript-eslint does not support 7 yet.
- CLDR 49.1 gives Kannada and Urdu Western digit grouping. The number checker will only
  flag what CLDR backs, so it will accept both groupings there.

## 2. Design system and viewer shell

**Built.** Design tokens for both themes, 16 components on Radix primitives, and the app
shell: top bar, hash routing, theme switch, command palette, shortcuts sheet, focus handling
and view transitions. `scripts/build-fonts.ts` makes 23 web fonts from the pinned Noto files.

**The look.** Devanagari letters hang from a line called the shirorekha. The viewer uses the
same idea: the top bar, tabs, dialogs and messages hang from a strong line, and the active
item thickens it.

**Try it.** `pnpm build:fonts`, then `pnpm --filter @akshar/viewer dev` or
`pnpm --filter @akshar/viewer storybook`.

**Tested.** 32 stories are checked in both themes for visual changes and with axe (no
violations). 15 browser tests cover navigation, focus, the palette, shortcuts, the theme and
five widths from 360 to 2560 px. A unit test checks the contrast of every text and background
pair, and another fails on any colour, size or duration that is not a token. First load is
137 KB of gzipped JavaScript; the budget is 200 KB. Lighthouse gives 100 for performance,
accessibility and best practices, on both desktop and mobile settings.

**What went wrong.** axe found an empty listbox in the command palette when nothing matches.
The message now stands outside the list. Tooltips also opened behind dialogs.

**Screenshots.** [360 light](docs/screenshots/shell/360-light.webp),
[360 dark](docs/screenshots/shell/360-dark.webp),
[1440 light](docs/screenshots/shell/1440-light.webp),
[1440 dark](docs/screenshots/shell/1440-dark.webp).

## Needs you

1. Look at the design system: run `pnpm --filter @akshar/viewer storybook`, or open the
   images in `apps/viewer/e2e/__screenshots__`. Later parts build on it.

## Blocked

Nothing.

## Ideas

Nothing yet.
