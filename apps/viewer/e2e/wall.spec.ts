import { expect, test, type Page } from '@playwright/test';
import { allowCanvas } from './canvas';

/** Moving over the wall: the canvas with the pictures and the links on top go together. */
test.use({ baseURL: 'http://127.0.0.1:4804' });

const cell = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });
const canvas = (page: Page) => page.locator('main canvas');

async function open(page: Page, address = '/') {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(address);
  await ready(page);
  return errors;
}

async function ready(page: Page) {
  await page.getByRole('grid').waitFor();
  await expect(page.locator('[data-pending]')).toHaveCount(0);
}

/** The picture behind a link as the reader sees it, without what the link itself draws. */
async function pictureBehind(page: Page, name: string) {
  const box = (await cell(page, name).boundingBox())!;
  const inset = { x: 0.1, y: 0.3 };
  return page.screenshot({
    clip: {
      ...{ x: box.x + box.width * inset.x, y: box.y + box.height * inset.y },
      ...{ width: box.width * (1 - 2 * inset.x), height: box.height * 0.6 },
    },
  });
}

/** How different two pictures are, from 0 to 1. */
const difference = (page: Page, first: Buffer, second: Buffer) =>
  page.evaluate(
    async (sources) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const size = 60;
          const context = new OffscreenCanvas(size, size).getContext('2d')!;
          context.drawImage(image, 0, 0, size, size);
          return context.getImageData(0, 0, size, size).data;
        }),
      );
      let sum = 0;
      for (let i = 0; i < a!.length; i++) sum += Math.abs(a![i]! - b![i]!);
      return sum / a!.length / 255;
    },
    [first.toString('base64'), second.toString('base64')],
  );

for (const drawing of ['canvas', 'page'] as const) {
  test.describe(`pictures in the ${drawing}`, () => {
    test.beforeEach(async ({ page }) => {
      if (drawing === 'canvas') await allowCanvas(page);
    });
    const started = (page: Page) => expect(canvas(page)).toHaveCount(drawing === 'canvas' ? 1 : 0);

    test('drags the wall like a map, without opening a screen', async ({ page }) => {
      const errors = await open(page, '/#/?zoom=288');
      await started(page);
      const link = cell(page, 'Home, Tamil');
      const before = (await link.boundingBox())!;
      await page.mouse.move(700, 500);
      await page.mouse.down();
      await page.mouse.move(500, 300, { steps: 5 });
      // A hand that stops before it lets go does not throw the wall.
      await page.waitForTimeout(150);
      await page.mouse.up();
      const after = (await link.boundingBox())!;
      expect(after.x - before.x).toBeCloseTo(-200, 0);
      expect(after.y - before.y).toBeCloseTo(-200, 0);
      await expect(page).toHaveURL(/#\/\?zoom=288$/);
      // A click without moving still opens the screen.
      await cell(page, 'Product, Tamil').click();
      await expect(page).toHaveURL(/#\/screen\/product\/ta/);
      expect(errors).toEqual([]);
    });

    test('glides on after a throw, but not when the reader wants less motion', async ({ page }) => {
      await open(page, '/#/?zoom=288');
      await started(page);
      const scroller = page
        .getByRole('grid')
        .locator('xpath=ancestor::*[contains(@class,"scroller")]');
      const top = () => scroller.evaluate((element) => element.scrollTop);
      // With its own clock, so that the speed of the hand does not depend on this computer.
      const session = await page.context().newCDPSession(page);
      const throwUp = async () => {
        const start = Date.now() / 1000;
        const send = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', step: number) =>
          session.send('Input.dispatchMouseEvent', {
            ...{ type, x: 700, y: 700 - step * 25, timestamp: start + step / 100 },
            ...{ button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 },
          });
        await send('mousePressed', 0);
        for (let step = 1; step <= 6; step++) await send('mouseMoved', step);
        await send('mouseReleased', 6);
      };
      await throwUp();
      await expect.poll(top).toBeGreaterThan(160);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.reload();
      await ready(page);
      await throwUp();
      await page.waitForTimeout(200);
      expect(await top()).toBeCloseTo(150, 0);
    });

    test('zooms with Ctrl and the wheel around the pointer', async ({ page }) => {
      // Narrow, so that the wall is wider than the window and can stay under the pointer.
      await page.setViewportSize({ width: 700, height: 800 });
      await open(page, '/#/?zoom=200');
      await started(page);
      const link = cell(page, 'Home, Hindi');
      const box = (await link.boundingBox())!;
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(at.x, at.y);
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -100);
      await page.keyboard.up('Control');
      await expect(page).not.toHaveURL(/zoom=200/);
      const larger = (await link.boundingBox())!;
      expect(larger.width).toBeGreaterThan(box.width * 1.1);
      // What was under the pointer still is. Names do not grow, so it is not the exact middle.
      expect(Math.abs(larger.x + larger.width / 2 - at.x)).toBeLessThan(2);
      expect(Math.abs(larger.y + larger.height / 2 - at.y)).toBeLessThan(2);
      // The browser itself has not zoomed the page.
      expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
    });

    test('comes back to the same place', async ({ page }) => {
      await open(page, '/#/?zoom=288');
      await started(page);
      await cell(page, 'Home, Urdu').focus();
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
      const last = page.locator(':focus');
      await expect(last).toHaveAccessibleName(/Urdu/);
      const name = (await last.getAttribute('aria-label'))!;
      await expect(last).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Enter');
      await page.getByRole('link', { name: 'Back to the wall' }).click();
      await expect(cell(page, name)).toBeInViewport({ ratio: 1 });
    });
  });
}

test('shows the same pictures when the canvas gets lost', async ({ page }) => {
  await allowCanvas(page);
  await open(page, '/#/?zoom=150');
  await expect(canvas(page)).toHaveCount(1);
  const drawn = await pictureBehind(page, 'Product, Hindi');
  const other = await pictureBehind(page, 'Home, Hindi');
  await canvas(page).evaluate((element: HTMLCanvasElement) =>
    element.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
  );
  await expect(canvas(page)).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  const shown = await pictureBehind(page, 'Product, Hindi');
  // The browser and the canvas make pictures smaller in slightly different ways.
  expect(await difference(page, drawn, shown)).toBeLessThan(0.04);
  expect(await difference(page, drawn, other)).toBeGreaterThan(0.12);
});
