import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { parseExpression } from '@babel/parser';
import type { Expression } from '@babel/types';

/** Files with code that can show text. Tests and stories are not part of the app. */
const SOURCE = /\.(?:[cm]?[jt]sx?|vue)$/;
const SKIPPED = /\.d\.[cm]?ts$|\.(?:test|spec|stories|e2e)\.\w+$|\.min\.js$/;
const SKIPPED_FOLDER =
  /^(?:\..*|node_modules|dist|build|out|coverage|__(?:tests|mocks|snapshots)__)$/;
/** Nobody writes files this long by hand. */
const LONGEST = 1_000_000;

/** All source files in the given files and folders, in a fixed order. */
export async function sourceFiles(paths: readonly string[], base: string): Promise<string[]> {
  const files = new Set<string>();
  const walk = async (path: string) => {
    const entries = await readdir(path, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const inside = join(path, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDER.test(entry.name)) await walk(inside);
      } else if (SOURCE.test(entry.name) && !SKIPPED.test(entry.name)) {
        if ((await stat(inside)).size < LONGEST) files.add(inside);
      }
    }
  };
  for (const path of paths) {
    const full = resolve(base, path);
    const info = await stat(full).catch(() => {
      throw new Error(`code: there is no file or folder ${full}.`);
    });
    if (info.isDirectory()) await walk(full);
    else files.add(full);
  }
  return [...files];
}

/** A path for people and links: from the config file on, with forward slashes. */
export const shortPath = (file: string, base: string) => relative(base, file).split(sep).join('/');

export interface MessageEntry {
  text: string;
  line: number;
}
/** The messages of one language, with the line of each. */
export interface MessageFile {
  file: string;
  messages: Map<string, MessageEntry>;
}

/** Reads a JSON file of messages. Keys of nested groups are joined with dots, as in home.title. */
export async function readMessageFile(file: string): Promise<MessageFile | undefined> {
  const text = await readFile(file, 'utf8').catch(() => undefined);
  if (text === undefined) return undefined;
  const messages: MessageFile['messages'] = new Map();
  const walk = (node: Expression, key: string) => {
    if (node.type === 'StringLiteral') {
      messages.set(key, { text: node.value, line: node.loc!.start.line });
    } else if (node.type === 'ObjectExpression') {
      for (const item of node.properties) {
        if (item.type !== 'ObjectProperty' || item.key.type !== 'StringLiteral') continue;
        walk(item.value as Expression, key ? `${key}.${item.key.value}` : item.key.value);
      }
    } else if (node.type === 'ArrayExpression') {
      node.elements.forEach((item, index) => walk(item as Expression, `${key}.${index}`));
    }
  };
  // JSON is JavaScript, too, and this parser knows the lines.
  walk(parseExpression(text.replace(/^\uFEFF/, '')), '');
  return { file, messages };
}
