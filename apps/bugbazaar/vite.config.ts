import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { parse } from 'yaml';

const yaml: Plugin = {
  name: 'yaml',
  transform(source, id) {
    if (!id.endsWith('.yaml')) return undefined;
    const { plants } = parse(source) as { plants: unknown };
    return { code: `export const plants = ${JSON.stringify(plants)};`, map: null };
  },
};

export default defineConfig({ plugins: [react(), yaml], build: { target: 'es2023' } });
