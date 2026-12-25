import { expect, test } from 'vitest';
import { brief, fixtures } from './fixture';

const check = fixtures();
const heading = (text: string, css: string) => `<h1 style="font-size:30px;${css}">${text}</h1>`;

test('a line height that is too low for the marks of the script', async () => {
  const css = 'line-height:0.8;overflow:hidden';
  const [problem, ...more] = await check('hi', heading('कीटों ने बनाया', css), heading('Bugs', css));
  expect(more).toEqual([]);
  expect(problem).toMatchObject({
    class: 'clipping',
    severity: 'serious',
    message: { id: 'clipping.line-height', params: { lineHeight: 24, minimum: 1.4 } },
  });
});

test('advises a line height that is enough', async () => {
  const texts = { te: 'క్ష్మ స్త్రీ', ta: 'பூச்சிகள் செய்தவை', kn: 'ಉತ್ಪನ್ನಗಳು', ur: 'کیڑوں کی بنائی' };
  for (const [language, text] of Object.entries(texts)) {
    const css = (height: unknown) => `line-height:${String(height)};overflow:hidden`;
    const [problem] = await check(language, heading(text, css(1)));
    const { minimum } = problem!.message.params;
    expect(await check(language, heading(text, css(minimum))), `${language} ${minimum}`).toEqual(
      [],
    );
  }
});

test('a fixed height that cuts the bottoms off, although the line height is fine', async () => {
  const css = 'line-height:1.6;height:36px;overflow:hidden';
  const [problem] = await check('te', heading('ఉత్పత్తులు', css), heading('Products', css));
  expect(problem!.message).toMatchObject({
    id: 'clipping.height',
    params: { edge: 'bottom', room: 36 },
  });
});

test('whole lines that are lost, but not where English loses them too', async () => {
  const css = 'width:280px;line-height:1.6;height:50px;overflow:hidden';
  const text = 'பூச்சிகள் செய்தவை, உங்களுக்காக';
  expect(brief(await check('ta', heading(text, css), heading('By bugs', css)))).toEqual([
    ['clipping.lines', 'critical', text],
  ]);
  const more = heading('Made by bugs, and brought all the way to your home', css);
  expect(brief(await check('ta', heading(text, css), more))).toEqual([]);
});

test('a second line that runs out of a button', async () => {
  const css = 'font:inherit;width:180px;height:36px;padding:0;border:1px solid;display:block';
  const html = `<button style="${css}">ഓർഡർ റദ്ദാക്കുക എന്നേക്കുമായി</button>`;
  expect((await check('ml', html, `<button style="${css}">Cancel</button>`))[0]!.message.id).toBe(
    'clipping.spill',
  );
});

test('a text below the end of its box matters only when the end can be seen', async () => {
  const page = (css: string, text: string) =>
    `<div id="foot" style="display:flow-root;height:30px;${css}"><p style="margin:20px 0 0">${text}</p></div>`;
  const found = async (css: string, english = 'Privacy') =>
    brief(await check('ta', page(css, 'தனியுரிமை'), page(css, english))).map(([, level]) => level);
  expect(await found('background:#eee')).toEqual(['minor']);
  expect(await found('border:solid #888;border-width:1px 0')).toEqual(['minor']);
  // A line above the last part of a page does not show where that part ends.
  expect(await found('border-top:1px solid #888')).toEqual([]);
});

test('lines so close that marks touch', async () => {
  const text = 'ఉత్పత్తులు అన్నీ ఇక్కడ ఉన్నాయి చూడండి';
  expect(brief(await check('te', heading(text, 'line-height:1;width:200px')))).toEqual([
    ['clipping.touching', 'minor', text],
  ]);
});

test('letters over a gap in the line below do not touch it', async () => {
  // The same tight lines twice. Only the second text has marks right above each other.
  const css = 'line-height:1.05;width:110px';
  const touching = async (text: string) => brief(await check('hi', heading(text, css)));
  expect(await touching('कमल कमल')).toEqual([]);
  expect(await touching('फूफूफू कीकीकी')).toEqual([['clipping.touching', 'minor', 'फूफूफू कीकीकी']]);
});

test('says nothing when there is room', async () => {
  for (const [language, text] of [
    ['hi', 'अपनी ज़रूरत की चीज़ें चुनें'],
    ['ta', 'உங்கள் பொருட்களைத் தேர்ந்தெடுக்கவும்'],
    ['ml', 'നിങ്ങളുടെ ഉൽപ്പന്നങ്ങൾ'],
    ['ur', 'اپنی پسند کی چیزیں چنیں'],
  ] as const) {
    // Some strokes of the Nastaliq style of Urdu reach far above the line.
    const lineHeight = language === 'ur' ? 2.8 : 1.6;
    const css = `line-height:${lineHeight};overflow:hidden;width:340px`;
    expect(brief(await check(language, heading(text, css))), language).toEqual([]);
  }
  // Latin digits have no marks, so a tight box is fine for them.
  expect(brief(await check('hi', heading('1,45,000', 'line-height:1;overflow:hidden')))).toEqual(
    [],
  );
});
