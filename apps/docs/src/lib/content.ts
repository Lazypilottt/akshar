import { getCollection, render, type CollectionEntry } from 'astro:content';
import { PAGES } from './site';

const entries: (CollectionEntry<'pages'> | CollectionEntry<'documents'>)[] = [
  ...(await getCollection('pages')),
  ...(await getCollection('documents')),
];

/** Every page with its content and headings, in the order of the menu. */
export const pages = await Promise.all(
  PAGES.map(async (page) => {
    const entry = entries.find(({ id }) => id === (page.file ?? page.id));
    if (!entry) throw new Error(`The page "${page.id}" has no file.`);
    const { Content, headings } = await render(entry);
    const title = headings.find(({ depth }) => depth === 1)?.text;
    if (!title) throw new Error(`The page "${page.id}" has no title.`);
    return { ...page, title, Content, headings: headings.filter(({ depth }) => depth === 2) };
  }),
);

export type Page = (typeof pages)[number];
