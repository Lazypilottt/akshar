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

## 3. BugBazaar, the demo shop

**Built.** A small React shop with 12 screens in English and 12 Indian languages, light and
dark. `apps/bugbazaar/planted.yaml` lists 120 bugs that are there on purpose: ten per
language, one for each failure class. In every language five of the twelve screens are clean,
60 in all. `?plants=off` or `pnpm --filter @akshar/bugbazaar build:fixed` turns the bugs off.

**Try it.** `pnpm build:fonts`, `pnpm --filter @akshar/bugbazaar dev`, then open
`/cart?lang=te` and `/cart?lang=te&plants=off`.

**Tested.** Unit tests check the list: the counts, that no two bugs share a place, that
every cut falls inside a syllable, and that every translation is complete. 20 browser tests
open all 12 screens in all 12 languages with the bugs on and off, and check that exactly the
listed places differ. axe finds nothing in English, Tamil and Urdu in both themes. No screen
scrolls sideways from 360 to 2560 px.

**The bugs, by eye.** Each picture shows the correct text next to the planted bug:
[Hindi](docs/screenshots/bugbazaar/plants-hi.webp),
[Marathi](docs/screenshots/bugbazaar/plants-mr.webp),
[Bengali](docs/screenshots/bugbazaar/plants-bn.webp),
[Assamese](docs/screenshots/bugbazaar/plants-as.webp),
[Punjabi](docs/screenshots/bugbazaar/plants-pa.webp),
[Gujarati](docs/screenshots/bugbazaar/plants-gu.webp),
[Odia](docs/screenshots/bugbazaar/plants-or.webp),
[Tamil](docs/screenshots/bugbazaar/plants-ta.webp),
[Telugu](docs/screenshots/bugbazaar/plants-te.webp),
[Kannada](docs/screenshots/bugbazaar/plants-kn.webp),
[Malayalam](docs/screenshots/bugbazaar/plants-ml.webp),
[Urdu](docs/screenshots/bugbazaar/plants-ur.webp).
The 12 bugs of class 10 are boxes with no room to spare. They do no harm until the text gets
longer, so the pictures show only the tight box.

**Choices.**

- Messages use FormatJS. Its ICU format has plural and select rules, which is also what the
  checker for glued sentences will suggest as the fix.
- Numbers and dates come from the pinned CLDR data, not from the browser. Chromium has no
  data for Assamese and Odia, and writes Punjabi dates as "2026 M12 24".
- Every bug is limited to one language, so the list is an exact answer key.
- Chromium keeps joined Urdu letters joined when letter-spacing is set, and does not break a
  Kannada conjunct with `word-break: break-all`. Neither works as a planted bug, so those two
  use other mistakes.

**What went wrong.** In Urdu sentences the rupee sign jumped to the wrong side of the number.
Amounts now start with a left-to-right mark. Five planted bugs were hard or
impossible to see in the first pictures and were changed.

**Not checked.** The translations are drafts and marked `unreviewed` in
`apps/bugbazaar/src/messages/reviews.json`.

**Screenshots.** Home in Hindi: [360 light](docs/screenshots/bugbazaar/home-hi-360-light.webp),
[360 dark](docs/screenshots/bugbazaar/home-hi-360-dark.webp),
[1440 light](docs/screenshots/bugbazaar/home-hi-1440-light.webp),
[1440 dark](docs/screenshots/bugbazaar/home-hi-1440-dark.webp). Product in Tamil:
[360 light](docs/screenshots/bugbazaar/product-ta-360-light.webp),
[360 dark](docs/screenshots/bugbazaar/product-ta-360-dark.webp),
[1440 light](docs/screenshots/bugbazaar/product-ta-1440-light.webp),
[1440 dark](docs/screenshots/bugbazaar/product-ta-1440-dark.webp).

## 4. Capturing every screen

**Built.** `akshar run` opens every screen of an app in every language and viewport in
Chromium and saves, for each one: a full-page picture, the page's HTML, and a JSON file with
every visible text, its lines, its box, what cuts it off, its style, and the fonts that really
drew it. `akshar report` puts the run and the viewer into one folder that any file server can
show. The viewer does not read the data yet; that is part 6.

**Try it.** Build the shop and the viewer with `pnpm build`, then run
`pnpm akshar run -c apps/bugbazaar/akshar.config.ts --languages hi,ta`. Leave out
`--languages` for all twelve.

**Tested.** A full run of BugBazaar takes about two minutes on this machine (4 cores): 624
screens, none failed, 14,508 texts, all files valid against the schema. A second full run gave
the same files, byte for byte, apart from the start and end time in `run.json`. Tests run real
pages in Chromium: selectors, lines, clipping, ellipses, right-to-left text, shadow DOM,
continuing an interrupted run, failed pages, and folders that hold other files.

**Choices.**

- Languages can be switched by query, path, cookie, localStorage, header or your own steps.
- The full run has 13 languages (English is needed for comparison), 12 screens and 3
  viewports, plus one viewport with the fonts of a low-end Android phone.
- On Linux the browser sees only a chosen set of system fonts, so results do not depend on the
  computer. On macOS and Windows it uses the fonts that are installed.
- A new run moves the last one to `.akshar/previous`. A folder that holds anything else is
  never touched.
- Sites that are not on your own machine or network are visited one page at a time, with a
  pause, and only where their robots.txt allows it.

**What went wrong.** The first version left the shop's server running after a run. It now
stops everything it started, by force if needed, and a test checks that.

**Not tested.** macOS and Windows. Firefox and WebKit come in part 12.

## 5. The first four checkers

**Built.** `akshar run` now also checks what it captured and writes `findings.json`. It finds:

1. text that is wider than its place: cut off, shortened with "…", running over the edge of a
   button, or making the page scroll sideways;
2. letters, marks or whole lines cut off at the top or bottom, and lines so close that marks
   touch;
3. text that is not translated, in the wrong script, or a mix of scripts;
4. numbers, amounts and dates that are not written the way the pinned CLDR data describes.

Each finding names the element, the language, the measured cause and a fix. The same place on
several viewports is one finding. Its fingerprint uses the screen, the message key or
selector, the language and the kind of bug, never a position.

**Try it.** `pnpm akshar run -c apps/bugbazaar/akshar.config.ts`, then open
`apps/bugbazaar/.akshar/run/findings.json`.

**Tested.** 27 tests, nearly all on small pages in Chromium, include many cases that must stay
silent: names, units, scrolling lists, hidden labels, parts with their own `lang`. On
BugBazaar all 48 planted bugs of these four classes are found, with no false alarm. With the
planted bugs turned off there is no finding on 156 screens. I looked at the marked area of all
24 layout findings on their screenshots; every box sits on the damage.

**Choices.**

- A cut that also happens in English is only a minor finding, because the design allows it.
- Kannada and Urdu numbers may be grouped in thousands or in lakhs, because CLDR groups them
  in thousands. A date such as 5/6/2026 is left alone, because either order is possible.
- Names that stay in Latin letters go into `allowWords`. Short words in capitals, such as UPI,
  are accepted without it.

**What went wrong.** The first version found every bug but explained some of them badly, for
example "needs 103 px, but there is room for 120 px". It had ignored the padding of the button.

**Limits.** How far letters reach above and below the line is an estimate per script, measured
from the words of MediaWiki's translations with Noto Sans. Some texts need less than the
estimate, so there can be false alarms in tight boxes until part 9 measures the letters
themselves. These numbers come from a shop whose bugs were planted by the same project. Other
apps will be harder.

## 6. Measuring the checkers

**Built.** `akshar eval` compares a run with the list of planted bugs and prints recall,
precision, every miss and every false alarm. With `--require 95` it fails below 95 %. CI does
that on every push. The results are in [docs/accuracy.md](docs/accuracy.md).

**Try it.** `pnpm akshar eval --planted apps/bugbazaar/planted.yaml --run
apps/bugbazaar/.akshar/run`, after a run.

**Tested.** Unit tests cover matches, misses, false alarms, side effects and bugs that a run
cannot show.

## 7. The report

**Built.** `akshar run` and `akshar report` now write a report that opens from any file server.

- **Wall.** Screens are rows and languages are columns, the worst screens first. Each picture
  hangs from a line in the colour of its worst finding, with a mark, a number and outlines at
  the exact places. There are five sizes, and at first all languages fit the window if they can.
- **Inspector.** English and the other language next to each other, outlines on the picture,
  and for each finding the cause, a fix, close-ups of both languages, the message key and a
  selector to copy.
- **Findings.** The same findings as a table, for screen readers and for reading in order.
- **Filters and search** by severity, kind, language, screen, viewport, browser and system
  fonts, and over every text that was captured. The address holds all of it, so every view
  can be sent as a link.
- **Keyboard.** Arrow keys on the wall, `j` and `k` for the next and previous finding, `[` and
  `]` for languages, `/` for search. `?` lists them all.

**Try it.** `pnpm sample-report` makes a small report of the shop in 20 seconds. It needs
`pnpm --filter @akshar/viewer --filter @akshar/bugbazaar build` first. Then
`npx tsx scripts/serve.ts apps/viewer/.akshar/report 4804` and open `http://127.0.0.1:4804`.

**Pictures.** [docs/screenshots/v0.2](docs/screenshots/v0.2), on a phone and a desktop, in both
themes.

**Tested.**

- Every view in every state is a story with a picture in both themes: loading, no report,
  another version, broken, failed screens, no findings, nothing matches.
- Browser tests open, filter, search, follow links, inspect, copy, zoom and move by keyboard.
  They check every view with axe and for sideways scrolling at 360, 768, 1280, 1440 and
  2560 px in both themes.
- First load: 162 KB of JavaScript compressed, the limit is 200. Lighthouse gives 97 on a slow
  phone and 100 on a desktop for speed, 100 for accessibility and best practices, on the
  sample report.
- On the full report of 624 screens the slowest action takes 56 ms, the limit is 100. Another
  view opens in less than 100 ms.

**What went wrong.**

- The names of the languages alone made the page load ten complete fonts, 250 KB with four
  languages. A small font with only those names replaced them.
- The picture tests allowed 0.5 % of the pixels to differ. A whole heading could change
  unnoticed, and a few old pictures were out of date. They now allow 100 pixels.
- A screen that could not be captured said "Akshar found no problem". It now says that it was
  not checked.

**Limits.** On a computer four times slower than this one, six actions took between 100 and
240 ms. The wall is made of normal page elements; part 12 replaces it for very large runs.
Only Chromium was used for these tests. Colours, spacing and wording are my judgement so far.

## 8. Review of version 0.1.0

**Checked.**

- Lint, types, 175 unit tests, 39 viewer tests, 51 stories and 20 shop tests pass, and so do
  the limits for size and speed.
- A new full run has 624 screens and no failure. It finds all 48 planted bugs of the four
  kinds that have a checker, with no false alarm and no miss.
- I followed the README word for word in a new copy of the repository, and then checked a
  small app that is not part of it. Both worked.
- The design checklist passes on every view of the report.

**Fixed on the way.** When the browser was closed during a run, Akshar blamed every remaining
screen and built a report from them. It now stops, keeps what it has, and the same command
continues from there.

**Not checked.** CI has never run, because there is no repository on GitHub yet. Nobody but me
has looked at the design, and no fluent reader at the translations.

## 9. Syllables

**Built.** `akshar-script` splits text into grapheme clusters, as in Unicode 18, and into the
syllables that must stay whole in each of the ten scripts. [docs/segmentation.md](docs/segmentation.md)
lists the rules and where they come from.

**Try it.** `pnpm exec vitest run packages/script`. The cases are in
`packages/script/test/syllables`, one file per script.

**Tested.**

- All lines of the test file of Unicode, and the consortium's word lists for six scripts.
- 189 tricky cases, between 16 and 24 for each script.
- 36,000 different words from the translations of MediaWiki, drawn with HarfBuzz once as a whole and once
  syllable by syllable. The shapes agree. How this was done is in the document.
- The splitter in Chromium, Firefox and WebKit. For most scripts it gives the same result. For
  Kannada it differs in 56 % of the words and for Punjabi in 4 %, because browsers part
  conjuncts there. In Urdu they do not know joined letters.

**What went wrong.** The comparison with HarfBuzz found two mistakes that my own cases had
missed: a stretched Urdu word was parted, and a joiner in Kannada was treated as in Hindi.

**Limits.** No fluent reader has confirmed the cases. Whether a letter such as the Tamil
aytham should stay with its neighbour is a question for them.

| Script     | Languages         | Confirmed by a reader |
| ---------- | ----------------- | --------------------- |
| Devanagari | Hindi, Marathi    | not yet               |
| Bengali    | Bengali, Assamese | not yet               |
| Gurmukhi   | Punjabi           | not yet               |
| Gujarati   | Gujarati          | not yet               |
| Odia       | Odia              | not yet               |
| Tamil      | Tamil             | not yet               |
| Telugu     | Telugu            | not yet               |
| Kannada    | Kannada           | not yet               |
| Malayalam  | Malayalam         | not yet               |
| Arabic     | Urdu              | not yet               |

## 10. The real letters

**Built.** For every text on a screen, Akshar finds the font files that drew it, among the web
fonts of the page and the fonts of the system, and lays the text out again with HarfBuzz. It
now knows

- how far the letters of each line really reach, which the check for cut-off letters uses,
- which characters no font has,
- where a mark has no letter to sit on,
- whether a font has lost the rules that join letters.

The last three get their checkers in the next part.

**Try it.** `pnpm exec vitest run packages/script packages/checkers`, or
`pnpm exec tsx scripts/measure-clipping.ts` for the comparison with pixels.

**Tested.**

- On 14,508 texts of a full run, the fonts that Akshar finds were compared with those that
  Chromium names. They agree on 99.7 %. I looked at every kind of difference: line breaks,
  direction marks and spaces, which draw nothing, and letters that no font has.
- 720 boxes with known pixels. Cut-off letters are now reported with 95.6 % precision in place
  of 60.8 %. [docs/accuracy.md](docs/accuracy.md) has the table.
- All 48 planted bugs are still found, with no false alarm.
- Fonts that lack a script or have lost their rules, and the Noto fonts, which are clean.

**What went wrong.**

- The library that unpacks web fonts mixes them up when it unpacks two at once, and I first hid
  the error. They are now unpacked one by one, and an unreadable font is reported.
- My first measurement said that Urdu was 28 px off. The letters of one box reached into the
  gap where I measured the next one.
- The inspector sometimes painted only the top of a tall picture. A picture test found it. The
  two pictures are now decoded before they are painted.

**Limits.** Only Chromium says which system fonts it used. For the other browsers, text in a
system font still uses the usual reach. `size-adjust` in a font rule is ignored.

## 11. Four checkers for scripts

**Built.**

- **Letters that do not join**: a mark without a letter, which browsers show on a dotted circle;
  vowels typed as two characters, such as अो for ओ; a web font that lost its joining rules; and
  Urdu stored as separate letter shapes.
- **Missing characters**: letters that no font has, so that the reader sees boxes; a web font
  without the letters of the language; a font that has only some of them; and a font file that
  did not load. One mistake in a list of fonts is one finding, with every text that it hits.
- **Text cut inside a syllable**, by the app or by the browser's own "…".
- **Lines broken inside a syllable**, by a line break in the text or by CSS.

A run now keeps a copy of the translation files that the config names, so that the checkers can
compare a shortened or wrapped text with the full one. Placeholders in messages are understood.

**Try it.** `pnpm akshar run -c apps/bugbazaar/akshar.config.ts` and then
`pnpm akshar eval --planted apps/bugbazaar/planted.yaml --run apps/bugbazaar/.akshar/run`.

**Tested.**

- All 96 planted bugs of the eight kinds are found, with no false alarm.
- The shop without planted bugs gives no finding on 624 screens.
- The rules for marks and vowels gave no false alarm in 255,144 words of real translations.
- The last visible character before "…" was compared with what Chromium paints: 1,291 of 1,291
  are right. [docs/accuracy.md](docs/accuracy.md) says how.
- I opened one finding of each new kind in the report and looked at it.

**What went wrong.**

- The first score was 93 of 96, with 10 false alarms. The false alarms were punctuation in
  another font. The misses were messages with a placeholder, like `{house} Station Road`.
- The place of the "…" was wrong in 11 % of the texts: the probe allowed half a pixel too much
  and split letters that belong together.
- The small HarfBuzz library does not know that browsers draw a dotted circle in अो. The list
  of such vowels now comes from HarfBuzz's own source, and the right spelling from Unicode.

**Limits.** When the app cuts or wraps a text itself, and neither the translation files nor
another screen show the full text, only clear cases are found. Fonts of the system can be
examined only in Chromium on Linux. A syllable that the browser cuts is a minor finding, because
the usual finding for "…" stands at the same place.

## 12. Stress text

**Built.**

- `data/expansion.json`: how much wider translations are than English, per language and per length
  of the English text. It is measured on the interface texts of MediaWiki 1.46.0 and their
  translations, with the Noto fonts. FLORES-200, the corpus in the plan, has whole sentences from
  news and Wikipedia. Buttons and labels are what breaks layouts, so I chose interface texts.
- `@akshar/pseudo`, which turns an English text into fake text in one of the twelve languages. The
  fake text is as wide as nine of ten translations. It uses the tallest syllables of the script
  that are not taller than nineteen of twenty real words. The same text always gives the same
  result.
- `akshar run --pseudo`, which opens the English app and replaces its texts. Names, numbers and
  parts with `translate="no"` stay. The report goes to its own folder and is marked “Stress text”.
- A checker for places without room for longer translations. A finding is serious when not even a
  translation of the usual width fits.
- The English version of the demo shop now contains the CSS mistakes of all languages. They show
  only when the page gets another language.

**Try it.** `pnpm akshar run --pseudo -c apps/bugbazaar/akshar.config.ts`, then
`pnpm serve apps/bugbazaar/.akshar/pseudo/report`.

**Tested.**

- All 50 planted bugs that stress text can show are found: 12 that cut letters off, 24 boxes that
  are too narrow, and 14 mistakes in fonts. There is no false alarm.
  [docs/accuracy.md](docs/accuracy.md) has the table.
- Stress text for every text of the shop, in all languages: it has the wanted width, only complete
  syllables, no dotted circle, and none of the words that MediaWiki's translations contain.
- I looked at the pictures of stress text in six languages.

**What went wrong.**

- The first stress text for Urdu had words that are far taller than real ones, so even the shop
  without bugs looked broken. The height is limited now.
- Stress text found a real mistake in the demo shop. The lines of a long Urdu heading touched each
  other. The shop has more space between the lines of Urdu now.

**Limits.** Stress text needs an English app. It cannot show mistakes in translations, or in code
that shortens text or writes numbers. Texts that the app writes again after the change stay
English. One translation in ten is wider than stress text.

## 13. Firefox and WebKit

**Built.**

- `akshar run --engines chromium,firefox,webkit` checks the app in all three browsers.
- The inspector can show one screen in all browsers side by side. It says how many findings are not
  the same everywhere, marks them with “Only in …”, and makes the others step back.
- `akshar eval` scores every browser on its own.

**Try it.** Install the browsers with `pnpm exec playwright install firefox webkit`, run
`pnpm sample-report`, then `pnpm serve apps/viewer/.akshar/browsers/report`. Open a screen and
choose “Compare all”.

**Tested.**

- The shop on the phone viewport, 312 screens: Firefox and WebKit each find all 92 planted bugs that
  this run can show, with no false alarm. The shop without bugs, with stress text: no finding.
- How far letters reach and where “…” cuts a text, against the pixels of each browser. The tables
  are in [docs/accuracy.md](docs/accuracy.md).
- The same small pages with the same expected findings in every browser.
- Browser tests and pictures for the side-by-side view, also when one browser failed.

**What went wrong.**

- WebKit gives no width to the letters behind “…”, so Akshar at first saw no shortened text there.
- Firefox makes a line's box as tall as its tallest font. In Urdu, Akshar was wrong by 19 px on
  average. It is 0.2 px now.
- Two browsers that started at the same time prepared the same fonts twice, and the run stopped.

**Limits.** In this shop the browsers never differ in a finding, so the picture of a difference in the
stories is made by taking one finding out. WebKit on Linux draws Urdu in Nastaliq with letters in the
wrong places. Safari uses other code for that, and I cannot run Safari here.

## 14. A wall for thousands of pictures

**Built.**

- The wall can be dragged and thrown like a map. Ctrl or ⌘ with the wheel, or two fingers, zoom
  smoothly around the pointer. Scrolling and the keyboard work as before.
- Pictures come in five sizes, and the wall loads the size that it shows. The three small sizes hold
  a whole row in one file.
- With a graphics card, PixiJS draws the pictures. Without one, the page shows them itself, with the
  same look. The links on top are real links in both cases.
- `pnpm large-report` repeats the sample report until the wall has 2,002 pictures.

**Try it.** `pnpm sample-report && pnpm large-report`, then
`pnpm serve apps/viewer/.akshar/large`.

**Tested.** `pnpm test:speed` moves the 2,002 pictures and reads the browser's own trace. On a cloud
computer with 4 cores (Intel Xeon, 2.1 GHz) and no graphics card, window 1440 × 900:

| Pictures drawn by        | Scrolling | Zooming | Dragging |
| ------------------------ | --------- | ------- | -------- |
| the page                 | 60        | 60      | 60       |
| PixiJS, on the processor | 48        | 52      | 60       |

- Browser tests drag, throw, zoom and come back to the same place, in both ways of drawing, and
  compare the two pictures.
- The first load is 155 kB, 9 kB less than before. Lighthouse for a phone: 98, 100, 100.

**What went wrong.**

- I first drew everything with PixiJS, as planned. Without a graphics card that was slower than the
  page, and the start blocked a slow phone for 0.6 seconds. So PixiJS is only used with a card.
- Round corners on top of the canvas cost about a fifth of the time per frame. They are square now.
- Fast arrow keys could leave the focus one row behind.

**Limits.** The speed with a real graphics card is not measured, because I have none here.

## 15. A microscope for one syllable

**Built.**

- The microscope shows how a font builds one syllable, step by step: the characters, the split of
  vowel signs, the new order, each rule of the font, and the shapes in their final place. Shapes
  glide to their new place and keep their identity when they join.
- The steps come from HarfBuzz's own trace of its work (`font.trace()` in `akshar-script`). Which
  old shape became which new one is worked out from its messages.
- It opens from a finding, on the syllable that has the problem. Every other syllable of the text
  can be chosen. Play, a slider, a list of steps and the arrow keys move through the steps.
- The address holds the syllable and the step, so a link leads to exactly that picture.
- The report stores the outlines of the shapes it needs, not the fonts.

**Try it.** Run the demo shop as in the README, open a finding with Indian letters, and press "See
how the font builds the letters". Or `pnpm sample-report && pnpm serve apps/viewer/.akshar/report`
and open `/#/screen/checkout/te?finding=844c8f7d080d&syllable=main`.

**Tested.**

- For the 425 syllables of the ten syllable files, every step is compared with what HarfBuzz has at
  that moment, and the last one with the normal result of shaping. I planted two mistakes, a wrong
  order in Urdu and wrong origins of joined shapes. The tests noticed both.
- One syllable per script has all its steps written out in the test. I checked these against the
  OpenType rules, but no fluent reader has seen them yet.
- Browser tests use the button, keyboard, Play, the address, less motion, missing data, and axe on a
  phone and a desktop. Every state is a story with pictures in both themes.
- Opening it takes 32 ms and a step 40 ms on the cloud computer of part 14, or 56 and 72 ms at a
  quarter of its speed. At that speed, one old action, the first filter on the wall, takes 152 ms.

**What went wrong.**

- In Noto Nastaliq Urdu the plain letters have no shape of their own. The first step draws each
  letter as if it stood alone.
- Closing a dialog lost the place of the keyboard. The button that opened it has the focus again.

**Limits.** The microscope shapes one syllable alone, or in Urdu one group of joined letters. In the
whole text a font may draw it a little differently. System fonts in Firefox and WebKit are unknown, and it says so.

## 16. Review of version 0.2.0

**Checked** in a new copy of the repository, installed as the README says.

- Lint, types, 386 unit tests, 125 tests and stories of the viewer, 21 tests of the shop, and the
  limits for size and speed pass.
- Three full runs with all 12 languages, scored against the list of planted bugs:

| Run                                 | Screens | Planted | Found | False alarms |
| ----------------------------------- | ------: | ------: | ----: | -----------: |
| Chromium, translations              |     624 |      96 |    96 |            0 |
| Chromium, stress text               |     624 |      50 |    50 |            0 |
| Firefox and WebKit each, on a phone |     312 |      92 |    92 |            0 |

- The goal was to find 95 % and to be right in 90 %. Every kind reaches 100 %. The list and the
  checkers have the same author, so this says little about other apps.
- A tiny app that is not part of the repository, in three languages and three browsers. Akshar found
  the three mistakes that I had put in.

**Not checked.** CI has never run, because there is no repository on GitHub yet. No fluent reader has
checked the syllables, the translations or the microscope. Nobody but me has looked at the design.

**Pictures.** [docs/screenshots/v0.2](docs/screenshots/v0.2), on a phone and a desktop, in both
themes.

## 17. Sentences that are glued together

**What was built.** Akshar reads the code and the translation files of an app and finds sentences
that are put together from pieces, such as `t('You save') + amount + t('on this order')`. It also
finds counts without a plural rule, plural forms that a language is missing, and genders that are put
into a text as they are. It knows FormatJS, i18next and vue-i18n. A finding names the file and the
line and suggests one message for the whole sentence.

`akshar run` then looks for these sentences on the screens. Those that no screen shows stand in a
list of their own on the page with the findings.

**How to try it.** `pnpm akshar strings -c apps/bugbazaar/akshar.config.ts` prints the glued
sentences of the demo shop in a second. In a report, open "Findings" and filter by "Glued sentence".

**What was tested.**

- All 12 planted sentences are found, each on its screen, in Chromium, Firefox and WebKit.
- All kinds together: Chromium finds 108 of 108 planted bugs with no false alarm. Firefox and WebKit
  find 104. They miss the 4 that need the fonts of a low-end phone, and Firefox has 1 false alarm.
- Three small apps without a mistake, one for each library, give no finding.
- 56 tests for the ways to write such code, and for finding it on a screen.
- The code of three large open-source apps: 12 findings, of which 11 are right. Details in
  [docs/accuracy.md](docs/accuracy.md).

**What went wrong.**

- The first rules were wrong more often than right on the open-source apps. Names like `arrow_one`
  are no plural forms, and “Alt+drag” is no sentence.
- The demo shop itself had a count without a plural rule: "within {days} days". It has one now in all
  13 languages. My new Hindi, Marathi, Punjabi, Tamil, Telugu and Kannada forms for one day need a
  fluent reader, like the other texts of the shop.
- Reading order: the new list skipped a level of headings. The accessibility check found it.

**Limits.** The source language has to be English. Translation files have to be JSON. Svelte and
Angular templates are not read. Text that comes from a server is not in the code.

## 18. Suggested fixes

**What was built.** Two kinds of suggestions, both in the Inspector of the report:

- **CSS.** For text that is too wide or cut off, for letters without a font and for broken syllables,
  the report shows the CSS that fixes it, with a button to copy it and the reason. It follows fixed
  rules, needs no network and is made in every run. Rules for fonts and line heights apply only to
  the language that needs them.
- **Shorter translations.** `akshar fix` asks a language model, measures every suggestion with the font
  of the page, and drops what does not fit, loses a placeholder or has a typing mistake. Another
  request translates the rest back without knowing the original, and a third compares the meaning. A
  reader chooses in the report and saves the choices as a file. The app itself is never changed.

**How to try it.** `pnpm sample-report && pnpm serve apps/viewer/.akshar/report` and open
`/#/screen/profile/hi`. `pnpm akshar fix --show -c apps/bugbazaar/akshar.config.ts` prints what would
be sent for the demo shop, after a run.

**What was tested.**

- All 41 CSS suggestions for the shop were added at once and the 624 screens captured again. All 41
  findings were gone and none was new. The same with stress text: 46 of 46.
- 11 of the 12 texts that are too wide have a shorter one that fits. With these in the shop, the 11
  findings are gone. The texts are examples that a machine wrote in advance.
- Tests for each CSS rule, which check a page, add the rule and check again. Tests for the search for
  shorter texts, with a made-up provider. One makes sure that a name on the screen is never sent.
- The part that talks to the Claude API was tested only against a small server on the same machine,
  with good answers, declined ones, cut-off ones and a wrong key.

**What went wrong.**

- The line height that Akshar advised was too small in four scripts. The browser puts half of the
  extra height above the line and half below, and the old rule added it on one side.
- The first font rules applied to all languages and broke other pages. They now name the language.
- One Urdu heading had two mistakes, and the second showed only when the first was fixed. The
  suggestion now covers both.
- When a browser was not installed, a run left an empty folder that blocked the next run.

**Limits.** The model was never asked, because that needs an API key and costs money. So the goal of
this part, the share of suggestions that a reader accepts in each language, is **not measured**.

## 19. Comparing runs and checking pull requests

**What was built.**

- `akshar compare` sorts the findings of two runs into new, worse, fixed, unchanged and accepted. It
  knows a finding again by its id, which does not depend on places in pixels. If a screen could not be
  captured this time, its findings are "not checked" and not "fixed".
- `akshar baseline accept`, `list` and `prune` keep a file of accepted findings. Each has a reason and
  a last day. If an accepted finding gets worse, or its last day is over, it counts as new.
- The view "Compare" in the report: the groups of findings, and the old and new picture of a screen
  with a line that moves by mouse, finger or arrow keys. It has the same filters as the other views.
- A GitHub Action in [action](action). It runs Akshar, compares with the last run of the main branch,
  uploads the report, writes one comment and changes that one with every push. It can also put the
  report on GitHub Pages, and then the comment has pictures.

**How to try it.** `pnpm sample-report compare && pnpm serve apps/viewer/.akshar/compare/report` and
open "Compare". It shows two builds of the demo shop with different bugs.

**What was tested.**

- Every step of the action, with the real CLI, on the demo shop in 12 languages on a phone. GitHub was
  a small server and a Git repository on the same machine. The build without planted bugs passed. The
  build with them failed with 99 new findings and a comment that names, shows and explains the first
  ten. The three runs left one comment.
- Tests for the rules of the comparison, the list of accepted findings, the comment, forks that may
  not write, and two workflows that push to the site at once. The texts of an app cannot call people,
  link issues or add HTML in a comment.
- 8 browser tests for the view, and pictures of it in ten states in both themes.

**What went wrong.**

- The pictures for the comment failed for places with fractions of a pixel. No test had such a place.
  The run on the whole shop found it.
- A glued sentence in the code counted as fixed when a screen began to show it. It is now one mistake,
  wherever it is seen.

**Not tested.** The action has never run on GitHub. CI will do that with the first push.

## 20. Phones with few fonts

**What was built.** The font profile `low-end-android` was there since part 4, with a fixed list. Its
fonts can now be chosen, and letters that no font has are also found in Firefox and WebKit.
[docs/low-end-phones.md](docs/low-end-phones.md) explains what the profile shows, what it does not, and
which scripts each version of Android has a font for.

**How to try it.** The demo shop uses the profile on its small phone. Run
`pnpm akshar run -c apps/bugbazaar/akshar.config.ts --viewports phone-small --languages ml` and open
"One order": the same heading is fine with one set of fonts, and boxes with the other.

**What was tested.**

- The 4 planted headings show only with this profile. `akshar eval` now checks that: a bug that also
  shows with other fonts does not count as found.
- The whole shop in 12 languages: Chromium, Firefox and WebKit each find 108 of 108 planted bugs with
  no false alarm. Firefox and WebKit found 104 before.
- The shop with the fonts of Android 4.4: boxes in Gujarati, Odia and Punjabi, and in no other
  language. Those are the scripts that Android 4.4 has no font for.
- The shop without planted bugs in Firefox and WebKit, with translations and with stress text: no
  finding.
- A test in each browser that a word is as wide as the font of the profile makes it.

**What went wrong.** Firefox had never seen the fonts of a profile. Its sandbox does not let pages read
fonts in unusual folders, so every text without a web font was a row of boxes. No test looked at that,
and I found it only when a word had the same width with and without its font. The earlier results of
Firefox were right only because the demo shop uses web fonts nearly everywhere. With the fonts in place,
one false alarm showed a second mistake: Firefox gives Urdu and numbers boxes of different heights, and
Akshar took them for separate lines. Both are fixed and have tests.

**Not tested.** A real phone. The table of Android versions comes from the source code of Android, not
from phones.

## 21. The report in Hindi and Tamil

**What was built.** The report can be read in English, Hindi and Tamil, with a language button, entries in
the command palette, and the choice remembered. Findings, causes, fixes and the steps of the microscope
are translated too. Akshar also checks its own report in both languages, in CI as well, and fails on any
finding. Pictures are in [docs/screenshots/languages](docs/screenshots/languages).

**How to try it.** `pnpm --filter @akshar/viewer --filter @akshar/bugbazaar build && pnpm sample-report`,
then `pnpm serve apps/viewer/.akshar/report` for the report and `pnpm test:self` for the check. The check
takes about three minutes.

**What I chose.**

- The report starts in English, also in a browser that is set to Hindi, until fluent readers have checked
  the translations.
- Only the chosen language is loaded, so the first page stays at 164 kB of 200 kB.
- Texts that the report quotes from the checked app are marked with `translate="no"`. Akshar leaves the
  words in such texts alone, and still checks that they fit and have a font.

**What was tested.**

- `pnpm test:self`: 40 pages and dialogs in three sizes, no finding in Chromium, Firefox and WebKit. With
  a long Tamil text put back on purpose, it fails and names the place.
- Every message exists in all three languages, with the same placeholders and only letters of its script.
- The language button by mouse and keyboard, the palette, a language file that does not load, and axe
  with the menu open. 171 browser tests of the report and its stories pass.
- The demo shop again, because the way pages are measured changed: 108 of 108 planted bugs, and 46 of 46
  with stress text, with no false alarm. This was in Chromium only.
- Lighthouse: 100, 100 and 100 on a desktop, 98, 100 and 100 on a phone.

**What went wrong.** The first check of the report found nothing in the dialogs. They were in the
pictures, but not in the measurements: their code is loaded late, and Akshar had already measured. I only
saw it because a Tamil text was cut off in a picture and had no finding. The check had passed without
looking. It now measures again when a page changed before its picture. The other mistakes that the check
found in Akshar are in the [changelog](CHANGELOG.md). One was in the report itself: that Tamil text, which
is shorter now.

**Not tested.** No fluent reader has read the Hindi and Tamil texts. The job in CI has not run yet, because
nothing has been pushed.

## 22. Real apps, and a website

**What was built.** Akshar checked four open-source web apps that have translations into Indian languages,
and the false alarms that they showed are fixed. `apps/docs` is a website with a guide, the settings, a page
for each of the ten kinds of bugs, the script engine, the accuracy and how to contribute. A workflow puts
it on GitHub Pages together with the report of the demo shop. It runs only when somebody starts it.

**How to try it.** `pnpm build:docs && pnpm serve apps/docs/dist`. With the demo report: first
`pnpm akshar run -c apps/bugbazaar/akshar.config.ts`, then `pnpm site`.

**What I chose.**

- Every app ran locally, from its public code. No site of anybody was visited, and nothing was
  posted. The names of the apps are not in this file, because their projects should hear of the bugs first.
- The pictures and texts of the 30 examples come from real runs of the demo shop, once with its planted
  bugs and once without. The results in the samples of the script engine are computed when the site is built.
- The names and comments of the settings come from the code, so the page cannot fall behind it.
- The site and the report share the colours, letters, dark theme and shortcuts.

**What was tested.**

- The four apps gave 832 findings on 534 screens. 531 of them are texts that nobody translated. I went
  through them by kind and looked at the pictures. 116 are about what users write, such as titles of pages,
  which Akshar cannot tell from the texts of the app. The way to say so is in the guide.
- 57 browser tests of the site: axe on every page in both themes, no page wider than the window from 360 to
  2560 px, every link and anchor, search, shortcuts, theme, the menu on a phone, and all pages without
  JavaScript. Lighthouse gives 100, 100 and 100 on the three pages that it measures.
- All 27 links from the examples to the demo report, in a folder like the one on GitHub Pages.
- Everything of the first CI job, and the website's part, in a fresh copy of the repository.

**What went wrong.**

- The first texts of the site said that most translations are longer than English. The numbers from
  12 languages say otherwise: Hindi is often shorter. The texts now say what was measured.
- The report of the whole shop got 92 of 100 in Lighthouse on a phone. CI had only measured the small sample.
  The wall now loads small pictures first and gets 96 or 97, and CI measures the large report too.
- The first job in CI would have failed on GitHub: some tests need fonts that it never built.

**Pictures.** The start page: [360 light](docs/screenshots/site/home-360-light.webp),
[360 dark](docs/screenshots/site/home-360-dark.webp), [1440 light](docs/screenshots/site/home-1440-light.webp),
[1440 dark](docs/screenshots/site/home-1440-dark.webp). One kind of bug:
[360 light](docs/screenshots/site/clipping-360-light.webp), [360 dark](docs/screenshots/site/clipping-360-dark.webp),
[1440 light](docs/screenshots/site/clipping-1440-light.webp), [1440 dark](docs/screenshots/site/clipping-1440-dark.webp).

**Not tested.** The workflow that publishes the site has not run, because nothing has been pushed. The apps
were checked in Chromium only.

## 23. Two npm packages

**What was built.** `akshar-cli` with the command and the report, and `akshar-script` with syllables, fonts,
numbers and dates. Nothing is published.

**How to try it.** `pnpm build && pnpm build:packages && pnpm test:packages`. The test packs both, installs them in an
empty folder outside the repository, and finds two bugs in a small page there.

**What I chose.**

- On npm, the scope `@akshar` belongs to somebody else. So the two packages have the free names `akshar-cli` and
  `akshar-script`. The other parts of the repository are private and become a part of `akshar-cli`.
- The GitHub Action starts the Akshar that your project has installed, and never downloads one.

**What went wrong.** After building the packages, the command in this repository took the copy of the report's viewer
that was made for npm, also when a newer one was there. I noticed because new pictures showed the old
design. The copy now stands where only the published command looks.

## 24. Review of version 1.0.0

**Changed after walking every screen** at 360, 768, 1280, 1440 and 2560 px in both themes. Each picture shows before and after:

- On phones the top has two rows and not three, and the number of findings stands beside the filters:
  [wall](docs/screenshots/v1.0/polish/wall-360-light.webp), [inspector](docs/screenshots/v1.0/polish/inspector-360-dark.webp),
  [wall on a tablet](docs/screenshots/v1.0/polish/wall-768-light.webp).
- At 2560 px the pictures of the inspector stand in the middle, its panel stays narrow, and the columns of the table
  share the room: [inspector](docs/screenshots/v1.0/polish/inspector-2560-dark.webp),
  [findings](docs/screenshots/v1.0/polish/findings-2560-light.webp).
- One finding asked for a line height of 1.6 in its sentence and 1.7 in its CSS. Now both say 1.7, which is enough at
  every size. Suggested sizes are whole pixels.
- The list of shortcuts names the view "Compare" only when the report has one.

The website and the demo shop needed no change.

**Tested**, in a new clone of the repository, with the commands of the README and of CI:

- Formatting, linter, types, 555 unit tests, 96 stories in both themes, 75 tests of the report, 21 of the shop, 57 of
  the website. Every story, view and page has no finding in axe.
- The demo shop on 624 screens: 108 of 108 planted bugs, no false alarm. Before that, with the same checkers:
  Firefox and WebKit find 108 of 108 each on 1,248 screens, stress text finds 50 of 50, and the shop without bugs
  has no finding, also with stress text.
- Adding all suggested CSS at once removes all 41 findings that have some, and 51 of 51 with stress text. Nothing new
  appears.
- The report in Hindi and Tamil, checked by Akshar itself: 360 screens, no finding.
- First load: 164 kB of compressed JavaScript, the limit is 200. Lighthouse on a desktop: 100, 100, 100. On a phone, the small report:
  95 and 99 in two runs, 100, 100. The whole shop: 96, 100, 100. The website: 100, 100, 100.
- The wall with 2,000 pictures: 60 frames a second in scrolling, zooming and dragging. The machine has no graphics
  card, so this is without one.
- Both npm packages in an empty folder outside the repository.
- The steps of the GitHub Action, against a small stand-in for GitHub: a good build passes, a build with bugs fails, and
  one comment is kept up to date.

**What went wrong in the review.**

- The first new clone failed because my own preview servers used the same ports. I repeated everything.
- Pictures that three tests of the website and three stories compare with were older than the last changes. The tests of the stories
  passed in my folder, where the sample report was old as well, and failed in the clone.

**The first run of CI on GitHub.** Six of ten jobs passed, among them the whole shop with 108 of 108 planted bugs and no
false alarm, the GitHub Action in this repository, the wall at 60 frames a second and the npm packages. One job hung while
it was set up, so jobs have a time limit now. Three failed, and showed things that my computer had hidden:

- Its Chromium is set not to move letters to whole pixels. Without that, texts are up to a pixel wider or narrower, and the advice
  can differ from computer to computer. Akshar now sets this itself.
- Chromium drew a square ring around the round button of a suggestion. The ring is now around the whole suggestion.
- On the website, a shortcut did nothing when it came within a few milliseconds after a dialog closed.

**Not tested.**

- The GitHub Action in another repository, and its comment on a real pull request.
- `akshar fix` has not asked a real language model. Its tests use a small server on the same machine.
- No real phone, no macOS, no Windows, no Safari.
- No fluent reader has checked the translations, the syllables, or the Hindi and Tamil texts of the report.

**Pictures.** [docs/screenshots/v1.0](docs/screenshots/v1.0), on a phone and a desktop, in both themes. The recording in
the README is made by `scripts/record.ts`, in real time.

## Needs you

In this order:

1. **Look at the design.** The pictures are in [docs/screenshots/v1.0](docs/screenshots/v1.0) and
   [docs/screenshots/languages](docs/screenshots/languages). The parts of the design system are in
   `apps/viewer/e2e/__screenshots__`. Say what you would change.
2. **Publish the npm packages**, if you want to. You need an account on npmjs.com:

   ```bash
   npm login
   ```

   ```bash
   pnpm install && pnpm fetch-data && pnpm build && pnpm build:packages && pnpm test:packages
   ```

   ```bash
   pnpm --filter akshar-script --filter akshar-cli publish
   ```

   Then the README, `action/README.md` and the website can drop the sentences that say
   “not on npm yet”. The GitHub Action needs nothing more: other repositories can use it as
   `Lazypilottt/akshar/action@v1.0.0` from then on.

3. **Put the website online**, if you want to. On GitHub, set Settings → Pages → Source to "GitHub Actions".
   Then start Actions → Website → Run workflow. The address will be
   <https://lazypilottt.github.io/akshar/>, and the demo report is at `demo/` below it.
4. **Ask fluent readers.** All of this is open, for every language:
   - One reader per language for `apps/bugbazaar/src/messages/<language>.json` and the picture of that language's
     planted bugs in `docs/screenshots/bugbazaar`. Then set the status in `apps/bugbazaar/src/messages/reviews.json`.
   - The same readers for the file of their script in `packages/script/test/syllables`. Note it in the table in part 9.
   - One reader each for Hindi and Tamil for the texts of the report: `apps/viewer/src/i18n/<hi or ta>.ts` and
     `packages/checkers/src/messages/<hi or ta>.ts`. After that, the note "A draft" at the top of the files can go,
     and the report could follow the language of the browser.

   Name a reader only if they agree. The README has no names yet.

5. **Try `akshar fix` with a real model.** This needs an API key of the Claude API and costs a little
   money: at most 60 short requests for the demo shop. In the folder of the repository, run
   `pnpm akshar run -c apps/bugbazaar/akshar.config.ts`, then set `ANTHROPIC_API_KEY` and
   `AKSHAR_MODEL` (the name of a model) in the environment and run
   `pnpm akshar fix -c apps/bugbazaar/akshar.config.ts`. Ask the readers of point 4 to choose in the
   report and to send you the file from "Download the patch". Then
   `pnpm exec tsx scripts/accepted-fixes.ts apps/bugbazaar/.akshar/run <files>` prints the table for
   [docs/accuracy.md](docs/accuracy.md).
6. **Measure the speed on a laptop** with a graphics card: `pnpm exec playwright install firefox webkit`, `pnpm build`,
   `pnpm sample-report`, then `pnpm test:speed`. It prints the frame rate of the wall for PixiJS and for the page. If both reach 60, PixiJS could go, which would make the code simpler.
7. **Report the bugs in other projects.** The drafts are in private files that are not in git. Nothing has been posted.
   Each project has its own rules, which are noted beside its drafts.
8. **Record a video with your voice, publish the article and post about it.** The drafts are private files, too. Name the
   apps of point 7 only after their projects had time to answer.

## Blocked

Nothing.

## Ideas

- Assamese and Bengali share a script. Bengali text on an Assamese screen could be recognised
  by the letter র, which Assamese writes as ৰ.
- Report a page whose `lang` attribute does not match its text.
- Check letters that the style sheet adds with `::before` and `::after`. Akshar does not see them now.
- The other nine languages for the report.
- Show in Compare where two pictures differ, pixel by pixel.
- Clean up old report pages when a pull request is closed.
- Join a finding that a phone and a desktop show in different parts of the page.
- Group findings that come from the same style rule. One mistake in a design can give a hundred findings.
- A picture that social networks show for a link to the website.
