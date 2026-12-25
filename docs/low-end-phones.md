# Phones with few fonts

A text whose letters are in no web font of the page needs a font of the phone. If the phone has none
for that script either, the reader sees a row of empty boxes, or nothing at all. On your own computer you never notice,
because it has fonts for everything.

The font profile `low-end-android` shows such places. The browser sees the web fonts of the page and
a short list of system fonts, and nothing else:

```js
// In akshar.config.mjs
viewports: [{ name: 'phone', width: 360, height: 800 }],
fontProfiles: ['noto', { name: 'low-end-android', viewports: ['phone'] }],
```

This checks every screen with all Noto Sans fonts, and once more on the phone with the short list.
A place that is fine with the first and shows boxes with the second depends on a font of the phone.
The fix is a web font for that script.

## Which fonts are in the list

Noto Sans and Noto Sans Mono for Latin, two fonts for symbols, one for emoji, and Noto Sans Devanagari.
`fonts` changes the last part, the fonts for the scripts. The names are those of the Noto families, and
an empty list leaves only Latin, symbols and emoji:

```js
{ name: 'low-end-android', fonts: ['Noto Sans Devanagari', 'Noto Sans Tamil'] }
```

## What this is not

**It is not a copy of a certain phone.** It answers one question: does this text need a font that the
page does not bring? The list is shorter than that of most phones, on purpose.

Android itself comes with more. These are the scripts in the font lists of its
[source code](https://github.com/aosp-mirror/platform_frameworks_base/tree/master/data/fonts):

| Android   | Scripts of India with a font                                                |
| --------- | --------------------------------------------------------------------------- |
| 4.4       | Devanagari, Bengali, Tamil, Telugu, Kannada, Malayalam, and Arabic for Urdu |
| 5.0       | also Gurmukhi and Gujarati                                                  |
| 5.1       | also Odia                                                                   |
| 6.0 to 14 | the same                                                                    |

So a phone with a plain Android 5.1 or newer has a font for each of the ten scripts. Makers can change
the list, and Akshar has no data on what they leave out. Up to Android 14 none of the lists has a font in
the Nastaliq style, so Urdu looks different from what its readers are used to.

To come closer to Android 4.4, name its fonts:

```js
{
  name: 'low-end-android',
  fonts: [
    ...['Noto Sans Devanagari', 'Noto Sans Bengali', 'Noto Sans Tamil', 'Noto Sans Telugu'],
    ...['Noto Sans Kannada', 'Noto Sans Malayalam', 'Noto Naskh Arabic'],
  ],
}
```

Even then these things differ from a real phone:

- The Latin letters of Android are Roboto. Akshar uses Noto Sans, whose letters have other widths, so
  lines can break in other places.
- The fonts are the current Noto versions. Older ones have other shapes, sizes and mistakes.
- The browser is the current one for desktop computers, with the screen size of a phone. An old phone
  often has an old browser, which can also shape letters differently.
- Boxes look different in each browser.
- Slow networks are not part of it. A web font that arrives late is reported only when it does not
  arrive at all.

If many of your readers have a certain phone, look at your app on that phone as well.

## Where it works

Only on Linux, where a browser can be given its own list of fonts. On a Mac or on Windows the browser
keeps the fonts of the computer, and `akshar run` says so. CI on GitHub usually runs on Linux.

Chromium says which font drew a text, so Akshar knows that a letter is missing. Firefox and WebKit do
not. There Akshar compares the letters with the web fonts of the page and with the list.
