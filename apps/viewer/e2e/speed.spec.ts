import { expect, test } from '@playwright/test';

/**
 * Interaction to Next Paint, measured by the browser itself with the Event Timing API.
 * Runs on its own, because other tests at the same time would slow it down:
 *   pnpm test:speed
 * REPORT_URL measures another report, CPU_SLOWDOWN=4 plays a slower computer.
 */
const BUDGET_MS = 100;
test.use({ baseURL: process.env['REPORT_URL'] ?? 'http://127.0.0.1:4804' });

test(`answers every action within ${BUDGET_MS} ms`, async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const slow: { name: string; ms: number }[] = [];
    Object.assign(window, { slow });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEventTiming & {
        interactionId?: number;
      })[]) {
        if (entry.interactionId) slow.push({ name: entry.name, ms: entry.duration });
      }
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
  });
  const slowdown = Number(process.env['CPU_SLOWDOWN'] ?? 1);
  if (slowdown > 1) {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  }
  const worst: Record<string, number> = {};
  const measure = async (name: string, act: () => Promise<unknown>) => {
    await page.evaluate(() => (window as unknown as { slow: unknown[] }).slow.splice(0));
    await act();
    await page.waitForTimeout(400);
    worst[name] = await page.evaluate(() =>
      Math.max(0, ...(window as unknown as { slow: { ms: number }[] }).slow.map(({ ms }) => ms)),
    );
  };

  await page.goto('/');
  await page.getByRole('grid').waitFor();
  await page.waitForTimeout(500);
  const press = (key: string) => () => page.keyboard.press(key);
  await measure('filter', () => page.getByRole('button', { name: 'Serious' }).click());
  await measure('clear', () => page.getByRole('button', { name: 'Clear filters' }).click());
  await measure('order', () => page.getByRole('radio', { name: 'As in the app' }).click());
  await measure('open the filters', () =>
    page.getByRole('button', { name: 'Filters', exact: true }).click(),
  );
  await measure('close the filters', press('Escape'));
  await measure('zoom', press('-'));
  await measure('search', async () => {
    await page.keyboard.press('/');
    await page.keyboard.type('home', { delay: 40 });
  });
  await measure('leave the search', press('Escape'));
  await page.getByRole('link', { name: /^Home, English/ }).focus();
  await measure('arrow keys', async () => {
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowDown', 'End', 'Home']) {
      await page.keyboard.press(key);
    }
  });
  await measure('open the palette', press('Control+k'));
  await measure('close the palette', press('Escape'));
  await measure('open a screen', () => page.getByRole('link', { name: /^Home, Tamil/ }).click());
  await page
    .getByRole('img', { name: /^Close-up/ })
    .first()
    .waitFor();
  await measure('next finding', press('j'));
  await measure('next language', press(']'));
  await measure('findings', async () => {
    await page.keyboard.press('g');
    await page.keyboard.press('f');
  });
  console.log(
    Object.entries(worst)
      .map(([name, ms]) => `${name} ${ms} ms`)
      .join(', '),
  );
  expect(Object.entries(worst).filter(([, ms]) => ms > BUDGET_MS)).toEqual([]);
});

test('opens the next view at once, without a skeleton', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('grid').waitFor();
  await page.waitForLoadState('networkidle');
  const seen = await page.evaluate(
    () =>
      new Promise<{ ms: number; skeleton: boolean }>((resolve) => {
        const start = performance.now();
        let skeleton = false;
        const look = () => {
          if (document.querySelector('table')) {
            resolve({ ms: performance.now() - start, skeleton });
            return;
          }
          skeleton ||= document.querySelector('main [class*=skeleton]') !== null;
          requestAnimationFrame(look);
        };
        document.querySelector<HTMLElement>('nav a[href*=findings]')!.click();
        look();
      }),
  );
  console.log(`findings after ${Math.round(seen.ms)} ms`);
  expect(seen.skeleton).toBe(false);
  expect(seen.ms).toBeLessThan(250);
});
