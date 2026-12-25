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

/** Reads the translation files that the config names. Languages without a file are left out. */
export async function readMessages(
  config: ResolvedConfig,
  onNote: (note: string) => void,
): Promise<Record<string, Record<string, string>>> {
  if (!config.messages) return {};
  const messages: Record<string, Record<string, string>> = {};
  for (const language of [config.sourceLanguage, ...config.languages]) {
    const file = resolve(config.folder, config.messages.replaceAll('{language}', language));
    const text = await readFile(file, 'utf8').catch(() => undefined);
    if (text === undefined) {
      onNote(`There is no translation file ${file}.`);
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
