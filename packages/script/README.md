# akshar-script

What software has to know about Indian scripts: where a syllable ends, which script a word is in, what
a font does with a text, and how numbers and dates are written. It knows Hindi, Marathi, Bengali,
Assamese, Punjabi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam and Urdu.

```bash
npm install akshar-script
```

```js
import { graphemes, groupInLakhs, syllables } from 'akshar-script';

syllables('क्षत्रिय').map((part) => part.text); // ['क्ष', 'त्रि', 'य']

// The Kannada syllable strī is one syllable, and one grapheme since Unicode 18.
graphemes('ಸ್ತ್ರೀ').length; // 1

groupInLakhs('14500000'); // '1,45,00,000'
```

Fonts are shaped with [HarfBuzz](https://github.com/harfbuzz/harfbuzz):

```js
import { readFile } from 'node:fs/promises';
import { readFont } from 'akshar-script/read-font';

const font = await readFont(await readFile('NotoSansDevanagari-Regular.ttf'));
font.has('क'.codePointAt(0)); // true
font.shape('क्षि', { script: 'Deva', language: 'hi' }); // two glyphs for four characters
```

Everything except `akshar-script/read-font` also works in browsers.

The [guide](https://github.com/Lazypilottt/akshar/blob/main/apps/docs/src/content/script.mdx) shows more,
and [docs/segmentation.md](https://github.com/Lazypilottt/akshar/blob/main/docs/segmentation.md) names the
rules of Unicode that it follows. The syllable tests were written without a fluent reader, and none has
checked them yet.

Apache-2.0. The data from Unicode and CLDR is under the licence in `THIRD-PARTY.md`.
