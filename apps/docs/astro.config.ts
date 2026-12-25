import { satteri } from '@astrojs/markdown-satteri';
import mdx from '@astrojs/mdx';
import { defineConfig } from 'astro/config';
import { markdownPlugins } from './src/lib/markdown';

/** DOCS_BASE is the folder on the server, for example /akshar on GitHub Pages. */
const base = `${(process.env['DOCS_BASE'] ?? '').replace(/\/$/, '')}/`;

export default defineConfig({
  base,
  ...(process.env['DOCS_SITE'] && { site: process.env['DOCS_SITE'] }),
  trailingSlash: 'always',
  integrations: [mdx()],
  markdown: {
    // The colours are tokens: src/styles/tokens.css.
    shikiConfig: { theme: 'css-variables', wrap: true },
    processor: satteri({ hastPlugins: markdownPlugins(base) }),
  },
});
