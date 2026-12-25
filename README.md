# Akshar

Akshar finds layout and script bugs in web apps that speak Indian languages. It opens every
screen of an app in up to 12 languages and 10 scripts, checks what the browser really drew,
and shows the problems in a static web report.

[![The report of a demo shop: the wall of all screens and languages, one screen with a heading that is cut off in Telugu, the CSS that fixes it, how the font builds a syllable, and the table of findings](docs/demo/akshar.gif)](docs/demo/akshar.mp4)

This is the report of the demo shop in this repository, in real time. A script moves the mouse.
Click it for the [video](docs/demo/akshar.mp4), which is sharper. There are also
[pictures](docs/screenshots/v1.0) of each view on a phone and a desktop, light and dark.

## What it finds

The pictures and sentences are from the reports of the demo shop.

| Kind of bug                                                            | Example                                                                                                                                                  | What the report says                                                                                     |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Text that is too wide: cut off, shortened with “…”, or outside its box | <img src="apps/docs/src/examples/pictures/overflow-hi-broken.webp" width="280" alt="A Hindi button whose last letters are cut off">                      | The Hindi text is 100 px wide, but only 76 px are visible.                                               |
| Letters, marks or lines that are cut off at the top or bottom          | <img src="apps/docs/src/examples/pictures/clipping-te-broken.webp" width="280" alt="A Telugu heading without the lower parts of its letters">            | Letters and marks in Telugu reach 6.8 px past the visible area.                                          |
| Letters that do not join, or that show a dotted circle                 | <img src="apps/docs/src/examples/pictures/shaping-hi-broken.webp" width="280" alt="A Hindi sentence with a dotted circle in it">                         | The sign “ि” stands where no letter can take it.                                                         |
| Characters that the app's font does not have                           | <img src="apps/docs/src/examples/pictures/missing-glyphs-kn-broken.webp" width="280" alt="A row of empty boxes in place of a Kannada heading">           | No font on this device has the Kannada letters of this text.                                             |
| Text that is shortened in the middle of a syllable                     | <img src="apps/docs/src/examples/pictures/cut-syllable-hi-broken.webp" width="280" alt="A Hindi product name that ends in half a letter and three dots"> | Only “ब्” is left of “ब्रो”, which belongs together.                                                       |
| Lines that break in the middle of a syllable                           | <img src="apps/docs/src/examples/pictures/broken-syllable-hi-broken.webp" width="280" alt="A Hindi label with a line break inside a syllable">           | A line break parts “त्पा” into “त्” and “पा”.                                                              |
| Text that is not translated, or that mixes scripts                     | <img src="apps/docs/src/examples/pictures/untranslated-as-broken.webp" width="280" alt="An English label on an Assamese screen">                         | The Assamese screen shows the same text as the English one.                                              |
| Numbers, dates and amounts that are written in the wrong way           | <img src="apps/docs/src/examples/pictures/format-gu-broken.webp" width="280" alt="An amount with Gujarati and Latin digits">                             | The Gujarati number ૧,૫૦,540 has digits of two scripts.                                                  |
| Sentences that are glued together from parts                           | <img src="apps/docs/src/examples/pictures/concatenated-hi-broken.webp" width="280" alt="A Hindi sentence with its parts in the wrong order">             | The code joins “You save” + {money} + “on this order”.                                                   |
| Places without room for longer translations, found with stress text    | <img src="apps/docs/src/examples/pictures/length-risk-ta-broken.webp" width="280" alt="A button that is too narrow for Tamil stress text">               | A usual Tamil translation needs about 156 px, and one in ten more than 229 px. There is room for 164 px. |

Each finding also names the element and says how to fix it. Languages: Hindi, Marathi, Bengali, Assamese,
Punjabi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam and Urdu.

## Quick start

Akshar is not on npm yet, so it runs from this repository. You need Node.js 22.18 or newer and pnpm 10.
It was only tested on Linux.

```bash
git clone https://github.com/Lazypilottt/akshar.git && cd akshar
```

```bash
pnpm install && pnpm fetch-data && pnpm exec playwright install chromium
```

```bash
pnpm build
```

`fetch-data` downloads about 30 MB of fonts and Unicode data and checks every file against its
checksum. Now look for bugs in BugBazaar, the demo shop in this repository, in three languages:

```bash
pnpm akshar run -c apps/bugbazaar/akshar.config.ts --languages hi,ta,ur
```

```bash
pnpm serve apps/bugbazaar/.akshar/report
```

Open <http://127.0.0.1:4800>. The report is a folder of plain files, so any other file server
shows it as well.

## Check your own app

Write a file named `akshar.config.mjs`:

```js
export default {
  name: 'My shop',
  baseURL: 'http://localhost:3000',
  // Started when nothing answers at baseURL yet. Leave it out if the app is running.
  server: { command: 'npm start' },
  routes: ['/', '/cart', { path: '/profile', name: 'Profile' }],
  languages: ['hi', 'ta', 'bn'],
  // How the app is told which language to show: here /?lang=hi
  switchLanguage: { by: 'query', name: 'lang' },
  // Optional. Shows Akshar what a shortened or wrapped text says in full.
  messages: 'src/messages/{language}.json',
  // Optional. Where Akshar looks for sentences that the code glues together.
  code: ['src'],
};
```

```bash
pnpm akshar run -c path/to/akshar.config.mjs
```

The language can also be in the path, a cookie, localStorage, the `Accept-Language` header, or
a few Playwright steps. Steps can also open a menu or a dialog before a screen is captured. A
Storybook works in place of routes. The comments in
[`config.ts`](packages/capture/src/config.ts) describe every setting.

Names and words that stay in English go into `allowWords`. A phrase that the app marks with
`translate="no"`, such as a quote, may say anything, but it still has to fit and to have a font. The
same goes for `<code>` and `<kbd>`. A whole page with that mark is checked like any other.

Akshar uses Chromium unless you name other browsers:

```bash
pnpm exec playwright install firefox webkit
```

```bash
pnpm akshar run -c path/to/akshar.config.mjs --engines chromium,firefox,webkit
```

To see where a phone without fonts for your languages would show empty boxes, check one screen size
with fewer system fonts. [docs/low-end-phones.md](docs/low-end-phones.md) explains the list and what
it leaves out:

```js
  fontProfiles: ['noto', { name: 'low-end-android', viewports: ['phone'] }],
```

```bash
pnpm akshar strings -c path/to/akshar.config.mjs
```

reads only the code and the translation files. It lists sentences that are glued together from
pieces, counts without a plural rule and missing plural forms, each with the line in the code and
one message that would be better. It needs no browser and no running app. It knows React, Vue and
plain JavaScript or TypeScript with FormatJS, i18next or vue-i18n. `akshar run` does the same, and
shows on which screens the sentences stand.

Check only apps that are yours or that you may test. On sites that are not on your machine,
Akshar follows `robots.txt`, opens one page at a time and waits between pages.

## Fixing what it finds

Every finding says in a sentence how to fix it. Where a style sheet can help, the report also has the
CSS to copy, with the selector and the reason. Akshar makes it on your machine during `akshar run`.

For a translation that is too long, Akshar can ask a language model for shorter ones:

```js
  // In akshar.config.mjs. "messages" has to be set too, so that Akshar knows the whole message.
  fixer: {
    provider: 'claude',
    model: '...', // The name of a model of the Claude API
    glossary: { hi: { Order: 'ऑर्डर' } },
    tone: 'friendly',
  },
```

```bash
pnpm akshar fix --show -c path/to/akshar.config.mjs
```

prints what would be sent, and sends nothing. With `ANTHROPIC_API_KEY` in the environment,

```bash
pnpm akshar fix -c path/to/akshar.config.mjs
```

asks for suggestions. It measures each one with the font of the page, drops those that do not fit, and
has the rest translated back to see whether the meaning is still there. The report shows what is left.
Let someone who reads the language choose. "Download the patch" saves the choices as a JSON file with
the language, the key, the old and the new text. Akshar never changes the files of your app.

Only the message with its placeholders, its translation, the name of the screen, the kind of element,
the glossary and the tone are sent, never what the screen shows in the placeholders. Each request
costs money on your API account. Another service or model can take the place of Claude: `provider`
can also be an object with the three functions of
[`Provider`](packages/capture/src/provider.ts).

## Comparing two runs

`akshar run` keeps the run before the last one. After a change in your app, run it again and then:

```bash
pnpm akshar compare -c path/to/akshar.config.mjs
```

It lists the findings that are new, fixed and unchanged, and adds the view **Compare** to the report,
where a line moves between the old and the new picture of a screen. With `--fail-on serious` it ends
with an error when a new finding is serious or critical. A finding counts as fixed only if its screens
were captured again.

You can accept a finding for a while. It then no longer counts as new:

```bash
pnpm akshar baseline accept 9a376f67af74 --reason "Waits for the new design" --until 2027-03-31 -c path/to/akshar.config.mjs
```

The reason is required, and after the last day the finding counts as new again. Without `--until` that
is in 90 days. The list stands in `akshar.baseline.json` next to the config, to be committed with your
code. `akshar baseline list` prints it, and `akshar baseline prune` takes out what is gone.

There is also a [GitHub Action](action/README.md) that does this on pull requests and writes a
comment. Others can use it only when Akshar is on npm, and nobody has tried it in another repository yet.

## Before there are translations

```bash
pnpm akshar run --pseudo -c path/to/akshar.config.mjs
```

opens the English app and replaces its texts with stress text in every language of the config,
for example `[ङ्रीर्छृ छ्कृर्खृ लिङ्टीँ ठ्ठीट्गीँ]` for “Your cart is empty”. Stress text means nothing. It is as wide as nine
of ten real translations are, and full of tall letters. It shows which boxes are too narrow or
too low, and which fonts do not have the letters. The report goes to `.akshar/pseudo/report`.

## How it works

1. **Capture.** Chromium, Firefox or WebKit opens every screen in every language and size. A script that changes
   nothing records each piece of text: its place, its lines, its fonts, the box that cuts it
   off, and a picture of the whole page. Everything goes into a folder as JSON and WebP.
2. **Check.** Checkers read that folder and never the page itself. Each finding names the
   element, the language, the measured cause and a fix, and keeps its identity from run to run.
3. **Report.** The findings and pictures become a static web page.

## The report

- The **wall** shows every screen in every language. The worst screens come first. You can drag
  it like a map, and zoom with Ctrl or ⌘ and the wheel, with two fingers, or with `+` and `-`.
- The **inspector** shows one screen next to the English one, with the exact place, the cause
  and a fix for each finding, often with CSS to copy and shorter translations. After a run in several
  browsers it can also show them side by side, and names the findings that only some of them have.
- The **microscope** shows how the font builds one syllable: which characters it has, how they
  change places, which rule joins them, and where a dotted circle or a box comes from. Open it
  from a finding with the button "See how the font builds the letters".
- **Compare** shows what changed since an earlier run, with both pictures of each screen. It is
  there after `akshar compare`.
- The **table of findings** has the same content for reading in order and for screen readers.

Filters, search and the open finding are part of the address, so you can send a link to any
view. Everything works by keyboard; `?` lists the shortcuts.

The report itself can be read in English, [Hindi and Tamil](docs/screenshots/languages). It starts in
English, and the button beside the search changes the language.

## Accuracy

The demo shop has 120 bugs that are there on purpose, ten for each language. 108 of them show in the
translations, and the others only with stress text.

| Run                                          | Planted bugs | Found | False alarms |
| -------------------------------------------- | -----------: | ----: | -----------: |
| Chromium                                     |          108 |   108 |            0 |
| Firefox                                      |          108 |   108 |            0 |
| WebKit                                       |          108 |   108 |            0 |
| Stress text in Chromium                      |           50 |    50 |            0 |
| The shop without bugs, also with stress text |            0 |     0 |            0 |

The same project planted these bugs and wrote the checkers, so expect worse results in other apps.
[docs/accuracy.md](docs/accuracy.md) has the numbers for each kind of bug and explains them.

## Limits

- It checks what the browser draws. It does not judge whether a translation is good.
- The suggested CSS was tried on the demo shop only. Look at it before you use it.
- `akshar fix` has not been used with a real language model yet, so nobody knows how good the
  suggestions are. The shop uses examples that were prepared in advance.
- The translations of the demo shop are drafts. No fluent reader has checked them yet.
- The Hindi and Tamil texts of the report are drafts. No fluent reader has checked them yet either.
- Letters that a style sheet adds with `::before` or `::after` are not checked.
- Only Chromium says which fonts of the system it used. In Firefox and WebKit, texts in such fonts
  are checked less closely.
- The font profile for low-end Android phones shows which texts need a font of the phone. It is not a
  copy of a certain phone: [docs/low-end-phones.md](docs/low-end-phones.md) says what differs.
- WebKit on Linux draws Urdu in Nastaliq with letters in the wrong places. Safari uses other code
  for this, so look at Urdu in Safari itself.
- Text that the app itself cuts or wraps in a syllable is recognised with the translation files,
  or when the same text stands complete on another screen. Without either, only the clear cases
  are found.
- Glued sentences are found in the code only when the source language is English, because Akshar
  has to know which words leave a sentence open. Svelte and Angular templates are not read.
- The microscope shapes each syllable on its own. A font may draw it a little differently next to
  other letters. It needs to know the font, so it does not work for fonts of the system in Firefox
  and WebKit.
- Stress text is only as wide as most translations. A translation can still be longer.
- Fonts of the system can be examined only on Linux.

## Website

`apps/docs` is a website with a guide, three examples of each kind of bug, and what
`akshar-script` can do. It is not online yet. To read it on your computer:

```bash
pnpm build:docs && pnpm serve apps/docs/dist
```

This needs Node.js 22.23 or newer. After a run of the demo shop, `pnpm site` builds the website with
the report of the shop in it.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) says how to set things up, where they are and which checks to run.
What helps most is somebody who reads one of the languages. [PROGRESS.md](PROGRESS.md) says how each part was
built and tested, and what is still open.

## Credits

Fonts are from the [Noto project](https://github.com/notofonts). Text is laid out
with [HarfBuzz](https://github.com/harfbuzz/harfbuzz). Character data is from
[Unicode](https://github.com/unicode-org/unicodetools) and
[CLDR](https://github.com/unicode-org/cldr-json). Word statistics come from the translations of
[MediaWiki](https://github.com/wikimedia/mediawiki). Readers who check the languages will be named here if they
agree. So far nobody has.

Licensed under [Apache-2.0](LICENSE).
