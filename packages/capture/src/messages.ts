import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ResolvedConfig } from './config';

/** Turns nested translation files into one list. Keys are joined with dots: home.title. */
function flatten(value: unknown, key = ''): [string, string][] {
  if (typeof value === 'string') return [[key, value]];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([name, item]) =>
    flatten(item, key ? `${key}.${name}` : name),
  );
}

/**
 * The files that can hold the translations of a language: with its code, such as hi.json, or with
 * the code that the app has for it, such as hi-IN.json.
 */
export function messageFiles(
  config: Pick<ResolvedConfig, 'folder' | 'messages'> &
    Partial<Pick<ResolvedConfig, 'switchLanguage'>>,
  language: string,
): string[] {
  const how = config.switchLanguage;
  const own = how && 'values' in how ? how.values?.[language] : undefined;
  return [...new Set([language, own ?? language])].map((code) =>
    resolve(config.folder, config.messages!.replaceAll('{language}', code)),
  );
}

/** Reads the translation files that the config names. Languages without a file are left out. */
export async function readMessages(
  config: ResolvedConfig,
  onNote: (note: string) => void,
): Promise<Record<string, Record<string, string>>> {
  if (!config.messages) return {};
  const messages: Record<string, Record<string, string>> = {};
  for (const language of [config.sourceLanguage, ...config.languages]) {
    const files = messageFiles(config, language);
    let file = files[0]!;
    let text: string | undefined;
    for (file of files) {
      text = await readFile(file, 'utf8').catch(() => undefined);
      if (text !== undefined) break;
    }
    if (text === undefined) {
      onNote(`There is no translation file ${files.join(' or ')}.`);
      continue;
    }
    try {
      messages[language] = Object.fromEntries(flatten(JSON.parse(text)));
    } catch (error) {
      throw new Error(`${file} is not valid JSON: ${(error as Error).message}`, { cause: error });
    }
  }
  return messages;
}
