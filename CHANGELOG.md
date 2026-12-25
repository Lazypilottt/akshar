# Changelog

## Unreleased

- A new checker finds sentences that the code glues together from pieces, counts without a plural
  rule, and missing plural forms. It reads the code of React and Vue apps and their translation
  files. The report names the line in the code, and suggests one message for the whole sentence.
- `akshar strings` does the same without a browser.
- The report has CSS to copy for text that is too wide or cut off, and for letters without a font.
- `akshar fix` asks a language model for shorter translations, measures them with the font of the
  page and shows those that fit. It is off unless the config names a model. Choices from the report
  can be saved as a patch.
- `akshar compare` says which findings are new, fixed and unchanged since the run before, and adds a
  view to the report that shows both pictures of a screen with a line to move between them.
- `akshar baseline` accepts known findings, with a reason and a last day.
- A GitHub Action checks pull requests, writes one comment with the new findings, and fails only for
  those that are bad enough.
- The font profile `low-end-android` can be given the fonts of a certain phone. Letters that no font
  has are now found in Firefox and WebKit, too.
- Firefox did not see the fonts of the font profile. Every text without a web font was drawn as boxes,
  also with the full set of fonts.
- In Firefox, a line with Urdu and numbers was counted as several lines.
- The width of the boxes for missing letters is no longer reported as text that is too wide.
- The advised line height was too small for Telugu, Tamil, Malayalam and Kannada. It is now measured
  on both sides of the line.
- A run that cannot start, for example without a browser, leaves the folder of the last run alone.

The format of captures is now 1.2. Runs of older versions can still be opened.

## 0.2.0, 2026-12-25

- Four new checkers: letters that do not join, characters without a font, text that is shortened
  inside a syllable, and lines that break inside a syllable.
- `akshar run --pseudo` puts stress text into an English app and shows where translations will
  not fit, before there are any.
- `--engines chromium,firefox,webkit` checks an app in several browsers. The report shows them side
  by side and names the findings that only some of them have.
- A microscope in the report shows step by step how a font builds a syllable.
- The wall can be dragged and zoomed like a map, also with thousands of screens.
- Cut-off letters are measured with the fonts that drew them, which removes most false alarms.
- A run keeps a copy of the translation files.

Runs of version 0.1.0 can still be opened. The microscope needs a new run.

Not built yet: the checker for sentences that are glued together, fix suggestions beyond one
sentence, and comparing two runs.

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
