import { dirname, join, resolve } from 'node:path';
import { messageFiles, type ResolvedConfig } from '@akshar/capture';
import { SCHEMA_VERSION, SEVERITIES, type Code, type CodeProblem } from '@akshar/capture/schema';
import { readMessageFile, shortPath, sourceFiles } from './files';
import { checkForms, type Catalogs } from './forms';
import { judge, type Resolve } from './judge';
import { findLibrary } from './library';
import { findJoins } from './source';

/** What the analysis needs from the config. */
export type CodeConfig = Pick<
  ResolvedConfig,
  'folder' | 'code' | 'codeURL' | 'messages' | 'sourceLanguage' | 'languages' | 'allowWords'
> &
  Partial<Pick<ResolvedConfig, 'switchLanguage'>>;

const FORMS = ['_one', '_other', '_plural'];

/**
 * Reads the source code and the translation files of an app, without running it, and lists the
 * sentences that are put together from pieces and the counts without a plural rule.
 */
export async function analyseCode(
  config: CodeConfig,
  onNote: (note: string) => void = () => undefined,
): Promise<Code> {
  const catalogs: Catalogs = new Map();
  for (const language of [config.sourceLanguage, ...config.languages]) {
    if (!config.messages) break;
    for (const file of messageFiles(config, language)) {
      const found = await readMessageFile(file);
      if (!found) continue;
      catalogs.set(language, found);
      break;
    }
  }
  const source = catalogs.get(config.sourceLanguage)?.messages ?? new Map<string, never>();
  const texts = [...source.values()].map(({ text }: { text: string }) => text);
  const folders = [...config.code, ...(config.messages ? [dirname(config.messages)] : [])];
  const library = await findLibrary(
    [config.folder, ...folders.map((folder) => resolve(config.folder, folder))],
    texts,
  );

  /** Keys that end alike, for hooks that add the first part of a key by themselves. */
  const endings = new Map<string, string[]>();
  for (const key of source.keys()) {
    for (let at = key.indexOf('.'); at >= 0; at = key.indexOf('.', at + 1)) {
      const end = key.slice(at + 1);
      endings.set(end, [...(endings.get(end) ?? []), key]);
    }
  }
  const find = (key: string): string[] => {
    const plain = key.replace(/^[\w-]+:/, '');
    for (const name of [key, plain]) {
      if (source.has(name)) return [name];
      const forms = FORMS.map((form) => name + form).filter((form) => source.has(form));
      if (forms.length > 0) return forms;
    }
    const alike = endings.get(plain) ?? [];
    return alike.length === 1 ? alike : [];
  };
  const look: Resolve = ({ key, fallback }) => {
    const keys = find(key);
    // Some apps use the English text itself as the key.
    const text = (keys[0] !== undefined && source.get(keys[0])?.text) || fallback;
    return {
      keys: keys.length > 0 ? keys : [key],
      text: text ?? (/\s/.test(key) ? key : undefined),
    };
  };

  const files = await sourceFiles(config.code, config.folder);
  const joins = await findJoins(files, (key) => source.has(key), onNote);
  const names = new Set(config.allowWords.map((word) => word.toLowerCase()));
  const problems = joins.flatMap((join) => judge(join, look, library, names));
  const used = new Set(
    problems.flatMap(({ runs }) => (runs ?? []).flat().flatMap(({ keys }) => keys ?? [])),
  );
  problems.push(...checkForms(catalogs, config.sourceLanguage, library, used));
  return {
    schemaVersion: SCHEMA_VERSION,
    problems: problems
      .map((problem) => withPlace(problem, config))
      .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)),
  };
}

function withPlace(problem: CodeProblem, { folder, codeURL }: CodeConfig): CodeProblem {
  const file = shortPath(problem.place.file, folder);
  const { line } = problem.place;
  const url = codeURL
    ?.replaceAll('{file}', file.split('/').map(encodeURIComponent).join('/'))
    .replaceAll('{line}', String(line));
  return { ...problem, place: { file, line, ...(url && { url }) } };
}

export const codeFile = (run: string) => join(run, 'code.json');
