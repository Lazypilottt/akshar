import { cpSync } from 'node:fs';
import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/bin.ts', 'src/index.ts'],
  platform: 'node',
  target: 'node22.18',
  fixedExtension: false,
  dts: { entry: 'src/index.ts', tsc: { eager: true } },
  // The private packages of this repository become a part of the command.
  deps: { alwaysBundle: [/^@akshar\//], onlyBundle: [] },
  failOnWarn: true,
  onSuccess: () => cpSync('../../apps/viewer/dist', 'dist/viewer', { recursive: true }),
});
