import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/languages.ts', 'src/shape.ts', 'src/read-font.ts'],
  // Everything except read-font also works in browsers.
  platform: 'neutral',
  target: 'es2023',
  fixedExtension: false,
  dts: true,
  deps: { neverBundle: [/^node:/], onlyBundle: [] },
  failOnWarn: true,
});
