import { expect, test } from 'vitest';
import { brief, fixtures } from './fixture';

const check = fixtures();
const button = (text: string, css: string) =>
  `<button style="font:inherit;box-sizing:border-box;padding:0 8px;border:1px solid;white-space:nowrap;${css}">${text}</button>`;

test('a label that is cut off, with the numbers a reader can check', async () => {
  const css = 'width:100px;overflow:hidden;text-align:left';
  const [problem, ...more] = await check('hi', button('साइन आउट करें', css), button('Sign out', css));
  expect(more).toEqual([]);
  expect(problem).toMatchObject({ class: 'overflow', severity: 'serious' });
  const { need, room, english } = problem!.message.params;
  expect(problem!.message.id).toBe('overflow.cut');
  expect(need).toBeGreaterThan(100);
  expect(room).toBe(90);
  expect(problem!.area.x + problem!.area.width).toBeCloseTo(99, 0);
  expect(english).toBeLessThan(need as number);
});

test('an ellipsis: minor when English has one in the same place', async () => {
  const css = 'width:110px;overflow:hidden;text-overflow:ellipsis';
  const text = 'अपने ऑर्डर देखें';
  expect(brief(await check('hi', button(text, css), button('Orders', css)))).toEqual([
    ['overflow.ellipsis', 'serious', text],
  ]);
  expect(
    brief(await check('hi', button(text, css), button('See all of your orders', css))),
  ).toEqual([['overflow.ellipsis', 'minor', text]]);
});

test('the room for a text with an ellipsis is the box without its padding', async () => {
  const css = 'width:110px;overflow:hidden;text-overflow:ellipsis';
  const [problem] = await check('hi', button('अपने ऑर्डर देखें', css));
  const { need, room, hidden } = problem!.message.params;
  expect(room).toBe(92);
  expect(need).toBeGreaterThan(92);
  expect('अपने ऑर्डर देखें'.endsWith(hidden as string)).toBe(true);
});

test('a limited number of lines', async () => {
  const css =
    'width:100px;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2';
  const html = (text: string) => `<p style="${css}">${text}</p>`;
  const text = 'सात दिन के अंदर कभी भी वापस कर सकते हैं';
  const [problem, ...more] = await check('hi', html(text), html('Free returns'));
  expect(more).toEqual([]);
  expect(problem!.message).toMatchObject({ id: 'overflow.clamped', params: { visible: 2 } });
});

test('a label that runs over the edge of its button, also in Urdu', async () => {
  const css = 'width:100px;text-align:start';
  expect(brief(await check('as', button('কাৰ্টত যোগ কৰক', css), button('Add', css)))).toEqual([
    ['overflow.spill', 'serious', 'কাৰ্টত যোগ কৰক'],
  ]);
  expect(brief(await check('ur', button('قیمت کے لحاظ سے ترتیب', css)))).toEqual([
    ['overflow.spill', 'serious', 'قیمت کے لحاظ سے ترتیب'],
  ]);
});

test('a button that holds its label in another element', async () => {
  const css = 'width:90px;display:flex';
  const html = button('<span>കാർട്ടിൽ ചേർക്കുക</span>', css);
  expect(brief(await check('ml', html))).toEqual([['overflow.spill', 'serious', 'കാർട്ടിൽ ചേർക്കുക']]);
});

test('a text that makes the page scroll sideways', async () => {
  const html = (text: string) => `<p style="white-space:nowrap;width:max-content">${text}</p>`;
  const text = 'சென்னையில் இருந்து உங்கள் வீட்டு வாசலுக்கு';
  expect(brief(await check('ta', html(text), html('To your door')))).toEqual([
    ['overflow.page', 'serious', text],
  ]);
});

test('says nothing about texts that fit, scroll, wrap, or are hidden on purpose', async () => {
  const text = 'अपने सभी ऑर्डर यहाँ देखें और वापस करें';
  const html = `
    ${button('ठीक है', 'width:100px;overflow:hidden')}
    <p>${text}</p>
    <div style="overflow:auto;white-space:nowrap;border:1px solid">${text}</div>
    <p style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">छोटा</p>
    <span style="position:absolute;width:1px;height:1px;overflow:hidden">${text}</span>
    <input placeholder="नाम" />`;
  expect(brief(await check('hi', html))).toEqual([]);
});

test('a placeholder that is longer than its field', async () => {
  const html = `<input style="font:inherit;width:80px" placeholder="மின்னஞ்சல் முகவரி" />`;
  expect(brief(await check('ta', html))).toEqual([['overflow.cut', 'serious', 'மின்னஞ்சல் முகவரி']]);
});
