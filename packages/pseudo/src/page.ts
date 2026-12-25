import type { Page } from 'playwright';
import { inPage } from '@akshar/capture';
import { getLanguage } from '@akshar/script';
import { pseudo } from './index';

/**
 * Runs inside the page. Without `texts` it returns every text that a translator would get. With
 * `texts` it puts the new texts in their places and gives the page the language.
 */
export function replaceTexts(change?: {
  texts: Record<string, string>;
  language: string;
  direction: 'ltr' | 'rtl';
}): string[] {
  const found = new Set<string>();
  /** The new text, with the spaces that stood around the old one. */
  const replaced = (text: string) => {
    const trimmed = text.trim();
    if (trimmed) found.add(trimmed);
    const next = change?.texts[trimmed];
    return next === undefined ? undefined : text.replace(trimmed, () => next);
  };
  const SKIP = 'script,style,noscript,template,textarea,code,pre,kbd,samp,[translate=no]';
  const visit = (scope: Document | ShadowRoot) => {
    const root = scope instanceof Document ? scope.body : scope;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const runs: Text[][] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (node.parentElement?.closest(SKIP)) continue;
      // Neighbouring text nodes are one text for the reader.
      if (node.previousSibling && node.previousSibling === runs.at(-1)?.at(-1)) {
        runs.at(-1)!.push(node);
      } else runs.push([node]);
    }
    for (const run of runs) {
      const next = replaced(run.map((node) => node.data).join(''));
      if (next === undefined) continue;
      run.forEach((node, index) => (node.data = index === 0 ? next : ''));
    }
    for (const element of root.querySelectorAll('*')) {
      if (element.shadowRoot) visit(element.shadowRoot);
      if (element.closest('[translate=no]')) continue;
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        const placeholder = replaced(element.placeholder);
        if (placeholder !== undefined) element.placeholder = placeholder;
        if (/^(submit|button|reset)$/.test(element.type)) {
          const value = replaced(element.value);
          if (value !== undefined) element.value = value;
        }
      }
    }
  };
  if (change) {
    document.documentElement.lang = change.language;
    document.documentElement.dir = change.direction;
  }
  visit(document);
  return [...found];
}

/**
 * Makes a function that turns an open English page into stress text. Texts that repeat from page
 * to page are made only once.
 */
export function stressText(keep: readonly string[] = []) {
  const known = new Map<string, string>();
  const make = (text: string, language: string) => {
    const name = `${language}\n${text}`;
    const fake = known.get(name) ?? pseudo(text, language, { keep });
    known.set(name, fake);
    return fake;
  };
  return async (page: Page, language: string): Promise<void> => {
    const { direction } = getLanguage(language)!;
    const texts = (await page.evaluate(inPage(replaceTexts, undefined))) as string[];
    const fakes = Object.fromEntries(texts.map((text) => [text, make(text, language)]));
    await page.evaluate(inPage(replaceTexts, { texts: fakes, language, direction }));
  };
}
