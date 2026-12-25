import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { usedFonts } from '../src/fonts';
import { inPage, probe } from '../src/probe';

let browser: Browser;
let page: Page;
beforeAll(async () => {
  browser = await chromium.launch();
});
beforeEach(async () => {
  const context = await browser.newContext({ viewport: { width: 400, height: 600 } });
  page = await context.newPage();
});
afterAll(() => browser.close());

type Result = ReturnType<typeof probe>;
async function measure(body: string): Promise<Result> {
  await page.setContent(
    `<!doctype html><html lang="hi"><style>body{margin:0;font:20px/30px sans-serif}</style>${body}</html>`,
  );
  const options = { keyAttribute: 'data-key', stableAttributes: ['data-key', 'data-testid'] };
  return (await page.evaluate(inPage(probe, options))) as Result;
}

test('reads visible text once, with white space the way it is drawn', async () => {
  const { texts, lang } = await measure(`
    <h1>  नमस्ते\n  दुनिया </h1>
    <p>एक <b>दो</b> तीन</p>
    <p hidden>x</p><p style="visibility:hidden">x</p><p style="opacity:0">x</p>
    <span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">x</span>
    <script>'x'</script>`);
  expect(lang).toBe('hi');
  expect(texts.map((text) => text.text)).toEqual(['नमस्ते दुनिया', 'एक', 'दो', 'तीन']);
  expect(texts.map((text) => text.role)).toEqual(['heading', 'text', 'text', 'text']);
});

test('the font is known when a sentence begins with a blank of its own', async () => {
  // React makes two pieces of text from <b>…</b>{' '}{text}.
  const add = `const p = document.querySelector('p');
    p.append(' ', 'सिर्फ़ कोड में');`;
  const { texts } = await measure(`<p><b>तीन</b></p><script>${add}</script>`);
  expect(texts.map((text) => text.text)).toEqual(['तीन', 'सिर्फ़ कोड में']);
  const session = await page.context().newCDPSession(page);
  await session.send('DOM.enable');
  await session.send('CSS.enable');
  const fonts = await usedFonts(session, texts.length);
  expect(fonts.map((used) => used.length > 0)).toEqual([true, true]);
});

test('selectors use ids and stable attributes, and find exactly one element', async () => {
  const { texts } = await measure(`
    <main id="main"><p>a</p><p>b</p></main>
    <div id=":r1:"><i data-testid="total">c</i></div>
    <div id="radix-_r_h_"><b>f</b></div>
    <ul><li><i data-key="remove">d</i></li><li><i data-key="remove">e</i></li></ul>`);
  const found: Record<string, string> = {};
  for (const { text, selector } of texts) {
    found[text] = selector;
    expect(await page.locator(selector).allInnerTexts(), selector).toEqual([text]);
  }
  expect(found).toEqual({
    a: '#main > p:nth-of-type(1)',
    b: '#main > p:nth-of-type(2)',
    c: '[data-testid="total"]',
    f: 'body > div:nth-of-type(2) > b',
    d: 'body > ul > li:nth-of-type(1) [data-key="remove"]',
    e: 'body > ul > li:nth-of-type(2) [data-key="remove"]',
  });
});

test('finds the lines and which characters are on them', async () => {
  const { texts } = await measure(`<p style="width:60px">नमस्ते दुनिया<br>तीन</p>`);
  const lines = texts.map(({ text, lines }) => lines.map((l) => text.slice(l.start, l.end)));
  expect(lines).toEqual([['नमस्ते ', 'दुनिया'], ['तीन']]);
  expect(texts[0]!.lines[1]!.box.y - texts[0]!.lines[0]!.box.y).toBe(30);
});

test('finds the tightest area that cuts text off, per axis', async () => {
  const { texts } = await measure(`
    <div id="outer" style="overflow:hidden;width:100px;height:20px;border:1px solid">
      <div id="inner" style="overflow-x:clip;width:200px;white-space:nowrap">लंबा नाम वाला बटन</div>
    </div>
    <div id="scroll" style="overflow:auto;width:100px;white-space:nowrap">लंबा नाम वाला बटन</div>
    <div style="overflow:hidden;width:50px"><p id="free" style="position:absolute;margin:0">लंबा नाम वाला</p></div>`);
  const [cut, scrolls, free] = texts;
  const fixed = { width: 100, height: 20 };
  expect(cut!.clipX).toEqual({ from: 1, to: 101, selector: '#outer', fixed });
  expect(cut!.clipY).toEqual({ from: 1, to: 21, selector: '#outer', fixed });
  expect(cut!.frame!.selector).toBe('#inner');
  expect(cut!.panel!.selector).toBe('#outer');
  expect(scrolls!.clipX).toBeUndefined();
  expect(free!.clipX).toBeUndefined();
});

test('a window that a script moves over a large area cuts nothing off', async () => {
  const inside = (style: string) => `
    <div style="overflow:auto;width:100px;height:60px">
      <div style="width:900px;height:900px">
        <div style="overflow:clip;top:0;left:0;height:60px;${style}">
          <p style="margin:0;white-space:nowrap">लंबा नाम वाला बटन</p>
        </div>
      </div>
    </div>`;
  const { texts } = await measure(
    inside('position:sticky;width:100px') +
      inside('position:sticky;width:50px') +
      inside('width:100px'),
  );
  expect(texts.map(({ clipX }) => clipX && clipX.to - clipX.from)).toEqual([undefined, 50, 100]);
});

test('knows what stays the same in all languages', async () => {
  const { texts } = await measure(`
    <p>खोज: <q translate="no">Cash</q> <kbd>Page Up</kbd> <code><b>min-width</b></code></p>
    <button translate="no">English</button>
    <div translate="no"><h1>Not translated</h1><button>Save</button><i translate="no">Akshar</i></div>`);
  const asIs = Object.fromEntries(texts.map((text) => [text.text, text.asIs ?? false]));
  expect(asIs).toEqual({
    ...{ 'खोज:': false, Cash: true, 'Page Up': true, 'min-width': true, English: true },
    // An app that marks everything only keeps translating browsers away.
    ...{ 'Not translated': false, Save: false, Akshar: true },
  });
});

test('text that has to be scrolled to is still inside its box', async () => {
  const list = (dir: string) => `
    <div dir="${dir}" style="overflow:auto;width:100px;height:60px;border:1px solid">
      <p style="margin:0;white-space:nowrap">लंबा नाम वाला बटन</p><p>एक</p><p>दो</p><p>तीन</p>
    </div>`;
  const { texts } = await measure(
    `<div style="background:#eee">${list('ltr')}${list('rtl')}</div>`,
  );
  expect(texts).toHaveLength(8);
  for (const { text, box, panel } of texts) {
    expect(panel!.box.x, text).toBeLessThanOrEqual(box.x);
    expect(panel!.box.x + panel!.box.width, text).toBeGreaterThanOrEqual(box.x + box.width - 1);
    expect(panel!.box.y + panel!.box.height, text).toBeGreaterThanOrEqual(box.y + box.height);
    expect(panel!.inner.height).toBe(60);
  }
});

test('tells sizes in pixels from those that depend on the page', async () => {
  const css = 'overflow:hidden;max-height:4em;';
  const { texts } = await measure(`
    <p id="given" style="${css}width:12em">एक</p>
    <p id="part" style="${css}width:50%">दो</p>
    <p id="free" style="overflow:hidden">तीन</p>`);
  const [given, part, free] = texts.map((text) => text.clipX!.fixed);
  const em = texts[0]!.style.fontSize;
  expect(given).toEqual({ width: 12 * em, maxHeight: 4 * em });
  expect(part).toEqual({ maxHeight: 4 * em });
  expect(free).toBeUndefined();
});

test('knows how much of a text is left before an ellipsis', async () => {
  const css = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  const { texts } = await measure(`
    <p style="${css};width:120px">एक बहुत लंबा शीर्षक यहाँ है</p>
    <p style="${css};width:380px">छोटा</p>
    <p dir="rtl" style="${css};width:120px">ایک بہت لمبا عنوان یہاں ہے</p>
    <p style="overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;width:80px">एक दो तीन चार पाँच छह सात आठ नौ दस</p>`);
  const [long, short, rtl, clamped] = texts;
  for (const text of [long!, rtl!, clamped!]) {
    expect(text.style.textOverflow).toBe('ellipsis');
    expect(text.visibleEnd, text.text).toBeGreaterThan(3);
    expect(text.visibleEnd, text.text).toBeLessThan(text.text.length);
  }
  expect(short!.visibleEnd).toBeUndefined();
  expect(clamped!.visibleEnd).toBeLessThanOrEqual(clamped!.lines[1]!.end);
});

test('reads placeholders, button values and shadow roots', async () => {
  const { texts } = await measure(`
    <input placeholder="नाम" data-key="name" /><input value="aditya" placeholder="x" />
    <input type="submit" value="भेजें" /><x-box id="box"></x-box>
    <script>box.attachShadow({mode:'open'}).innerHTML='<p>छाया</p>'</script>`);
  expect(texts.map(({ text, kind, role, key }) => [text, kind, role, key])).toEqual([
    ['नाम', 'placeholder', 'field', 'name'],
    ['भेजें', 'value', 'button', undefined],
    ['छाया', 'text', 'text', undefined],
  ]);
  expect(texts[2]!.selector).toBe('#box >>> p');
});

test('changes nothing on the page', async () => {
  await measure('<p>एक</p><input placeholder="दो" />');
  const before = await page.content();
  await page.evaluate(inPage(probe, { keyAttribute: null, stableAttributes: [] }));
  expect(await page.content()).toBe(before);
});
