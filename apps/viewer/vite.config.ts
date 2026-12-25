import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs, so that a report works from any folder of any file server.
  base: './',
  plugins: [react()],
  build: {
    target: 'es2023',
    assetsInlineLimit: 0,
    // Whoever publishes a report also publishes these libraries.
    license: { fileName: 'third-party.md' },
  },
});
