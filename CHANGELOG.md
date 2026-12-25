# Changelog

## Unreleased

- Four new checkers: letters that do not join, characters without a font, text that is shortened
  inside a syllable, and lines that break inside a syllable.
- `akshar run --pseudo` puts stress text into an English app and shows where translations will
  not fit, before there are any.
- Cut-off letters are measured with the fonts that drew them, which removes most false alarms.
- A run keeps a copy of the translation files.

## 0.1.0, 2026-12-25

The first version that can be used, from a clone of the repository.

- `akshar run` captures every screen of an app in every language with Chromium, checks it and
  builds a report.
- Checkers for text that is too wide, letters that are cut off, text that is not translated,
  and numbers and dates in the wrong format.
- A static report with a wall of all screens and languages, an inspector, a table of findings,
  filters and search.
- `akshar eval` scores a run against a list of planted bugs.
- BugBazaar, a demo shop in 12 Indian languages with 120 planted bugs.

Not built yet: the other six kinds of bugs, Firefox and WebKit, stress text, fix suggestions
beyond one sentence, and comparing two runs.
