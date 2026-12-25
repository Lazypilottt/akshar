# Pinned data

`languages.json` lists the languages Akshar covers. `manifest.json` pins every
downloaded file by SHA-256. The files themselves go to `data/cache`, which is not
in git:

```bash
pnpm fetch-data
```

The command fails if any file differs from its pinned hash. To move to a new
version, change `scripts/sources.ts`, run `pnpm fetch-data --update`, then
`pnpm gen`, and review the diff.

| Data                        | Version    | Source                                                                                             | Licence            |
| --------------------------- | ---------- | -------------------------------------------------------------------------------------------------- | ------------------ |
| Unicode Character Database  | 18.0.0     | [unicode-org/unicodetools](https://github.com/unicode-org/unicodetools), tag `final-18.0-20260916` | Unicode License v3 |
| HarfBuzz vowel sequences    | 15.2.0     | [harfbuzz/harfbuzz](https://github.com/harfbuzz/harfbuzz), from Microsoft                          | MIT                |
| CLDR                        | 49.1.0     | [unicode-org/cldr-json](https://github.com/unicode-org/cldr-json)                                  | Unicode License v3 |
| Noto fonts                  | 2026.12.01 | [notofonts/notofonts.github.io](https://github.com/notofonts/notofonts.github.io)                  | SIL OFL 1.1        |
| MediaWiki interface strings | 1.46.0     | [wikimedia/mediawiki](https://github.com/wikimedia/mediawiki)                                      | GPL-2.0-or-later   |

`expansion.json` says how much wider translations are than English, for every language and by
the length of the English text. `pnpm gen` measures it with the Noto fonts.

The MediaWiki strings are only used to measure how much longer translations are than
English. The strings are not copied into this repository or into any package; only the
measured ratios are.
