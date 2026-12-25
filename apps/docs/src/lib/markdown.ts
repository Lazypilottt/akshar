/** Small changes to every Markdown page. The files of the repository look right on GitHub as well. */
import { posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineHastPlugin, type HastPluginEntry } from 'satteri';
import { parts } from './language';
import { PAGES, REPOSITORY } from './site';

const ROOT = fileURLToPath(new URL('../../../..', import.meta.url));

/** Links between files of the repository lead to the page of the site, or else to GitHub. */
export function resolveLink(href: string, file: string, base: string): string {
  if (/^(?:[a-z]+:|#)/.test(href)) return href;
  if (href.startsWith('/')) return base + href.slice(1);
  const [path = '', hash] = href.split('#');
  const target = posix.normalize(posix.join(posix.dirname(file), path));
  const page = PAGES.find((one) => one.file === target);
  const address = page ? `${base}${page.id}/` : `${REPOSITORY}/blob/main/${target}`;
  return hash ? `${address}#${hash}` : address;
}

export const markdownPlugins = (base: string): HastPluginEntry[] => [
  defineHastPlugin({
    name: 'links',
    element: {
      filter: ['a'],
      visit(node, context) {
        const href = node.properties['href'];
        const file = context.fileURL ? relative(ROOT, fileURLToPath(context.fileURL)) : '';
        if (typeof href === 'string')
          context.setProperty(node, 'href', resolveLink(href, file, base));
      },
    },
  }),
  defineHastPlugin({
    name: 'languages',
    text(node, context) {
      const list = parts(node.value);
      if (list.every(({ lang }) => !lang)) return;
      context.replaceNode(
        node,
        list.map(({ text, lang }) =>
          lang
            ? {
                type: 'element',
                tagName: 'span',
                properties: { lang },
                children: [{ type: 'text', value: text }],
              }
            : { type: 'text', value: text },
        ),
      );
    },
  }),
  defineHastPlugin({
    name: 'tables',
    element: {
      filter: ['table'],
      visit(node, context) {
        // On a phone a wide table scrolls in its own frame, which the keyboard can reach.
        context.wrapNode(node, {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table'], tabIndex: 0, role: 'group', ariaLabel: 'Table' },
          children: [],
        });
      },
    },
  }),
];
