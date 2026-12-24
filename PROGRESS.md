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

## Needs you

Nothing yet.

## Blocked

Nothing.

## Ideas

Nothing yet.
