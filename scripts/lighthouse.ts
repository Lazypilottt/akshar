/**
 * Runs Lighthouse against a folder and fails when a score is below the budget.
 *   tsx scripts/lighthouse.ts <folder> [path ...]
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from 'playwright';
import lighthouse from 'lighthouse';
import { root } from './lib';

const [folder = 'apps/viewer/dist', ...paths] = process.argv.slice(2);
const BUDGET = 0.95;
const PORT = 4810;
const DEBUG_PORT = 9333;

const server = spawn('tsx', [join(root, 'scripts/serve.ts'), folder, String(PORT)], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((resolve) => server.stdout.once('data', resolve));
const browser = await chromium.launch({ args: [`--remote-debugging-port=${DEBUG_PORT}`] });
let failed = false;
try {
  for (const path of paths.length > 0 ? paths : ['/']) {
    for (const formFactor of ['desktop', 'mobile'] as const) {
      const desktop = formFactor === 'desktop';
      const result = await lighthouse(`http://127.0.0.1:${PORT}${path}`, {
        port: DEBUG_PORT,
        logLevel: 'error',
        onlyCategories: ['performance', 'accessibility', 'best-practices'],
        formFactor,
        screenEmulation: desktop
          ? { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false }
          : { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false },
        // The desktop preset of Lighthouse: a fast connection and no CPU slowdown.
        ...(desktop && {
          throttling: {
            rttMs: 40,
            throughputKbps: 10240,
            cpuSlowdownMultiplier: 1,
            requestLatencyMs: 0,
            downloadThroughputKbps: 0,
            uploadThroughputKbps: 0,
          },
        }),
      });
      const categories = Object.values(result?.lhr.categories ?? {});
      const line = categories.map((c) => `${c.title} ${Math.round((c.score ?? 0) * 100)}`);
      const low = categories.some((c) => (c.score ?? 0) < BUDGET);
      if (categories.length === 0 || low) failed = true;
      console.log(`${low ? 'FAIL' : 'ok  '} ${formFactor} ${path}: ${line.join(', ')}`);
      if (low) {
        for (const audit of Object.values(result?.lhr.audits ?? {})) {
          if (audit.score !== null && audit.score < 0.9)
            console.log(`     ${audit.id}: ${audit.displayValue ?? audit.title}`);
        }
      }
    }
  }
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
