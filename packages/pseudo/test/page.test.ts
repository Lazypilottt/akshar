import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { isPseudo } from '../src';
import { stressText } from '../src/page';

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(() => browser.close());

test('replaces what a translator would get, and nothing else', async () => {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html lang="en">
    <h1>  Your cart </h1>
    <p id="parts"></p>
    <p id="price">₹1,45,000</p>
    <p id="brand">BugBazaar</p>
    <p id="hindi" lang="hi">हिन्दी</p>
    <code>npm install</code>
    <p id="off" translate="no">Do not touch</p>
    <input placeholder="Search products"><input type="submit" value="Send now">
    <input id="typed" value="Typed text"><textarea>My own words</textarea>
    <select><option>Small size</option></select>
    <div id="host"></div>
    <script>
      parts.append('You have ', 'three', ' items');
      host.attachShadow({ mode: 'open' }).innerHTML = '<b>Inside a component</b>';
    </script></html>`);
  await stressText(['BugBazaar'])(page, 'ur');

  const text = (selector: string) => page.locator(selector).evaluate((e) => e.textContent!);
  const value = (selector: string, name: 'value' | 'placeholder') =>
    page.locator(selector).evaluate((e, key) => (e as HTMLInputElement)[key], name);
  const changed = [
    await text('h1'),
    await text('#parts'),
    await text('option'),
    await text('#host b'),
    await value('input >> nth=0', 'placeholder'),
    await value('[type=submit]', 'value'),
  ];
  expect(changed.filter((item) => !isPseudo(item))).toEqual([]);
  expect(await text('h1')).toMatch(/^ {2}\[.*\] $/);
  // Three neighbouring pieces are one text, not three.
  expect((await text('#parts')).match(/\[/g)).toHaveLength(1);
  expect([
    await text('#price'),
    await text('#brand'),
    await text('#hindi'),
    await text('code'),
    await text('#off'),
    await value('#typed', 'value'),
    await value('textarea', 'value'),
  ]).toEqual([
    ...['₹1,45,000', 'BugBazaar', 'हिन्दी', 'npm install', 'Do not touch', 'Typed text'],
    'My own words',
  ]);
  expect(await page.evaluate(() => [document.documentElement.lang, document.dir])).toEqual([
    'ur',
    'rtl',
  ]);
});
