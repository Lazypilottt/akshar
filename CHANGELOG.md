# Changelog

## 1.0.0, 2026-12-25

All ten kinds of bugs have a checker, runs can be compared, and pull requests can be checked.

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
- The report can be read in Hindi and Tamil. The translations are drafts that nobody has checked yet.
- A website with a guide, examples of every kind of bug, and the settings. It is not online yet.
- Two npm packages are ready: `akshar-cli` with the command, and `akshar-script` with syllables, fonts, numbers
  and dates. They are not published yet.
- The report of a large app opens faster on slow phones, because small pictures come first.
- On phones the top of the report takes two rows and not three. On very wide screens the pictures stand
  in the middle, and the panel beside them keeps a width that is easy to read.
- The sentence and the CSS of a finding now ask for the same line height, one that is enough at every
  size of the window.
- Chromium no longer moves letters to whole pixels, which some computers do and others do not. A text is
  now as wide on every computer as it is on a phone.
- What a page shows late, such as a dialog whose code is loaded first, could be in the picture and
  not in the measurements. Akshar now measures again when the page changed before the picture.
- A phrase marked with `translate="no"`, code and names of keys are no longer checked for their
  language and spelling.
- Arrows, symbols and emoji are in every font profile, and no longer reported as missing.
- A font that several frames of a page load was lost, and its letters were reported as missing.
- A single line above or below a part of the page is no longer taken for a box that cuts its text.
- A name in `allowWords` may have an ending in the language of the page, such as BugBazaarൽ. Menus of
  languages and paths of folders are no longer reported as untranslated.
- With thousands of messages, the check for joined sentences takes seconds. It took minutes before.
- A message with several lines is no longer reported as a piece of a sentence.
- Text that spills over in English as well is now a minor finding.
- Translation files can have the code that the app uses for a language, such as `hi-IN.json`.
- Text in a box that scrolls is no longer reported as outside the box around it.
- A name in `allowWords` that begins like a shorter one is now recognised.
- Ids that React 19 makes up are no longer part of what identifies a finding.
- A page with a text that begins with a separate space, as React can make it, could not be captured.
- The handle between the two pictures in Compare was an empty box on systems without its arrow.
- A run that cannot start, for example without a browser, leaves the folder of the last run alone.

The format of captures is now 1.2. Runs of older versions can still be opened.

Not tried yet: `akshar fix` with a real language model, a real phone, macOS and Windows. No fluent reader
has checked the translations and the lists of syllables.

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
