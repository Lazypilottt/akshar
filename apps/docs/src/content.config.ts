import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { PAGES } from './lib/site';

const files = PAGES.flatMap(({ file }) => file ?? []);

export const collections = {
  /** Pages that only the site has. */
  pages: defineCollection({ loader: glob({ base: './src/content', pattern: '**/*.mdx' }) }),
  /** Documents of the repository. Their ids are their paths. */
  documents: defineCollection({
    loader: glob({ base: '../..', pattern: files, generateId: ({ entry }) => entry }),
  }),
};
