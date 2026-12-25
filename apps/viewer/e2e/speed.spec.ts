import { expect, test, type Page } from '@playwright/test';
import { allowCanvas } from './canvas';

/**
 * Interaction to Next Paint, measured by the browser itself with the Event Timing API, and the
 * frame rate of a large wall, from the browser's performance trace.
 * Runs on its own, because other tests at the same time would slow it down:
 *   pnpm test:speed
 * REPORT_URL measures another report, CPU_SLOWDOWN=4 plays a slower computer.
 */
const BUDGET_MS = 100;
/** At 60 frames a second a frame has 16.7 ms. The work of the page has to fit in. */
const FRAME_WORK_MS = 16;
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
  await page.goto('/#/screen/home/ta');
  const microscope = page.getByRole('button', { name: /^See how the font/ });
  await microscope.waitFor();
  await measure('open the microscope', () => microscope.click());
  await measure('move through the steps', async () => {
    await page.getByRole('slider', { name: 'Step' }).focus();
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'Home']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(100);
    }
  });
  await measure('close the microscope', press('Escape'));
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

interface TraceEvent {
  name: string;
  ph: string;
  pid: number;
  tid: number;
  ts: number;
  dur: number;
  args: { name?: string };
}

/** What the page did for each frame, in milliseconds, without waiting for the graphics card. */
function workPerFrame(trace: Buffer): number[] {
  const { traceEvents } = JSON.parse(trace.toString()) as { traceEvents: TraceEvent[] };
  const main = new Set(
    traceEvents
      .filter(({ name, args }) => name === 'thread_name' && args.name === 'CrRendererMain')
      .map(({ pid, tid }) => `${pid}:${tid}`),
  );
  const events = traceEvents
    .filter(({ ph, pid, tid }) => ph === 'X' && main.has(`${pid}:${tid}`))
    .sort((a, b) => a.ts - b.ts);
  const frames: number[] = [];
  let work = 0;
  let task = { end: 0 };
  for (const { name, ts, dur } of events) {
    if (name === 'RunTask' && ts >= task.end) {
      work += dur;
      task = { end: ts + dur };
    }
    // A frame ends when the page hands it over. That waits until the canvas is drawn.
    if (name !== 'Commit') continue;
    frames.push((work - dur) / 1000);
    work = 0;
  }
  return frames;
}

const graphicsCard = (page: Page) =>
  page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const names = gl?.getExtension('WEBGL_debug_renderer_info');
    return String(names && gl?.getParameter(names.UNMASKED_RENDERER_WEBGL));
  });

for (const drawing of ['page', 'canvas'] as const) {
  test(`moves 2,000 pictures at 60 frames a second, in the ${drawing}`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(60_000);
    // The name of the graphics card has to be read before the test changes it.
    const graphics = await graphicsCard(page);
    if (drawing === 'canvas') await allowCanvas(page);
    await page.goto('http://127.0.0.1:4806/');
    await page.getByRole('grid').waitFor();
    await expect(page.locator('[data-pending]')).toHaveCount(0);
    await expect(page.locator('main canvas')).toHaveCount(drawing === 'canvas' ? 1 : 0);
    await page.evaluate(() => {
      const times: number[] = [];
      Object.assign(window, { times });
      const frame = (now: number) => {
        times.push(now);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    const results: { name: string; rate: number; work: number }[] = [];
    const measure = async (name: string, act: () => Promise<unknown>) => {
      await page.evaluate(() => (window as unknown as { times: number[] }).times.splice(0));
      await browser.startTracing(page, {
        categories: ['-*', 'devtools.timeline', 'disabled-by-default-devtools.timeline'],
      });
      await act();
      const work = workPerFrame(await browser.stopTracing()).sort((a, b) => a - b);
      const rate = await page.evaluate(() => {
        const { times } = window as unknown as { times: number[] };
        return ((times.length - 1) / (times.at(-1)! - times[0]!)) * 1000;
      });
      results.push({ name, rate, work: work[Math.floor(work.length * 0.95)]! });
    };

    await page.mouse.move(700, 500);
    await measure('scrolling', async () => {
      for (let i = 0; i < 100; i++) await page.mouse.wheel(0, 90);
    });
    await measure('zooming', async () => {
      await page.keyboard.down('Control');
      for (let i = 0; i < 100; i++) await page.mouse.wheel(0, i % 50 < 25 ? -8 : 8);
      await page.keyboard.up('Control');
    });
    await measure('dragging', async () => {
      for (let round = 0; round < 4; round++) {
        await page.mouse.move(700, 800);
        await page.mouse.down();
        for (let i = 0; i < 25; i++) await page.mouse.move(700 - i * 3, 800 - i * 22);
        await page.mouse.up();
        await page.waitForTimeout(250);
      }
    });
    console.log(
      `Pictures in the ${drawing}. Graphics: ${graphics}\n` +
        results
          .map(
            ({ name, rate, work }) =>
              `${name}: ${rate.toFixed(1)} frames a second, 95% of frames take ${work.toFixed(1)} ms`,
          )
          .join('\n'),
    );
    expect(results.filter(({ work }) => work > FRAME_WORK_MS)).toEqual([]);
    // Without a graphics card the processor draws the canvas, and readers get the page instead.
    if (drawing === 'canvas' && /SwiftShader|llvmpipe/i.test(graphics)) return;
    expect(results.filter(({ rate }) => rate < 57)).toEqual([]);
  });
}
