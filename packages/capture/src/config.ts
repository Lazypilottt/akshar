import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from 'playwright';
import { z } from 'zod';
import { FONT_PROFILES, BASE_FAMILIES, NOTO_FAMILIES, type FontProfile } from './font-profiles';
import type { Provider } from './provider';
import { SCHEMA_VERSION, viewport, type Engine, type Viewport } from './schema';

export type Steps = (page: Page) => Promise<void>;

export interface RouteConfig {
  path: string;
  /** Shown in the report. The path is used when there is no name. */
  name?: string;
  /** Screens that need a few steps after the page opens, for example an open menu. */
  states?: { name: string; steps: Steps }[];
}

/** A set of system fonts, much like those of a certain kind of phone or computer. */
export interface FontProfileChoice {
  name: FontProfile;
  /** Names of the viewports that show it. The default is all. */
  viewports?: string[];
  /**
   * Only for low-end-android: the fonts that the phone has besides Latin letters, symbols and emoji,
   * for example Noto Sans Tamil. The default is Noto Sans Devanagari.
   */
  fonts?: string[];
}

/** How the app is told which language to show. `values` maps a code such as hi to the app's own. */
export type LanguageSwitch =
  | { by: 'query'; name: string; values?: Record<string, string> }
  /** `template` uses {language} and {path}. The default is /{language}{path}. */
  | { by: 'path'; template?: string; values?: Record<string, string> }
  | { by: 'cookie'; name: string; values?: Record<string, string> }
  | { by: 'localStorage'; key: string; values?: Record<string, string> }
  /** The Accept-Language header and navigator.language. These are always set, too. */
  | { by: 'header' }
  | { by: 'steps'; steps: (page: Page, language: string) => Promise<void> };

/** Turns on `akshar fix`, which asks for shorter translations. Without it nothing is ever sent. */
export interface FixerConfig {
  /**
   * Who is asked. "claude" sends the message, its translation, the name of the screen and the
   * glossary to the Claude API, and reads the key from the environment. Anything else that can
   * answer the three questions of a Provider works as well.
   */
  provider: 'claude' | Provider;
  /** The model that is asked. Needed for "claude". */
  model?: string;
  /** Fixed translations by language, for example { hi: { Cart: 'कार्ट' } }. */
  glossary?: Record<string, Record<string, string>>;
  /** How the app speaks, for example "friendly, and polite to the reader". */
  tone?: string;
}

/** The docs site shows these settings with their types and comments. */
export interface AksharConfig {
  /** Name of the app in the report. */
  name?: string;
  /** Address of the app. The paths of the routes are added to it. */
  baseURL: string;
  /** Starts the app when nothing answers at baseURL yet. The timeout is in milliseconds. */
  server?: { command: string; cwd?: string; timeout?: number };
  /** The screens to check, as paths, or as objects with a name and states. */
  routes?: (string | RouteConfig)[];
  /** Address of a running or static Storybook. Every story becomes a route. */
  storybook?: string;
  /** Language codes to check, for example hi, ta, ur. */
  languages: string[];
  /** The language the app is written in. It is captured as well, to compare with. The default is en. */
  sourceLanguage?: string;
  /** How the app is told which language to show. */
  switchLanguage: LanguageSwitch;
  /**
   * Sizes of the screen in CSS pixels. `scale` is how many real pixels one of them has. The default
   * is 2 for narrow screens and 1 for others.
   */
  viewports?: (Omit<Viewport, 'scale'> & { scale?: number })[];
  /** Browsers that open every screen. */
  engines?: Engine[];
  /** System fonts the browser can see: noto, contrast or low-end-android. The default is noto. */
  fontProfiles?: (FontProfile | FontProfileChoice)[];
  /** Wait for this selector before a screen is captured. */
  ready?: string;
  /** Attribute that holds the message key of an element, for example data-i18n. */
  keyAttribute?: string;
  /** Attributes that make good selectors, best first. */
  stableAttributes?: string[];
  /**
   * Translation files, for example src/messages/{language}.json. When there is no hi.json, the code
   * that `values` of switchLanguage has for hi is tried as well.
   */
  messages?: string;
  /**
   * Files and folders with the source code, for example ['src']. Akshar looks there for sentences
   * that are put together from pieces. Nothing is run or changed.
   */
  code?: string[];
  /** Address of a line of code, for links in the report. `{file}` and `{line}` are filled in. */
  codeURL?: string;
  /** Words that may stay in Latin letters: brand names, units, codes. */
  allowWords?: string[];
  /** File with the findings that you accept for a while. "akshar baseline" writes it. */
  baseline?: string;
  /** Asks for shorter translations, with "akshar fix". Off unless it is given. */
  fixer?: FixerConfig;
  /**
   * Freezes the page's clock, so that dates do not change from run to run, for example
   * 2026-11-18T10:00:00+05:30.
   */
  now?: string;
  /** The theme that the app is asked for. The default is light. */
  colorScheme?: 'light' | 'dark';
  /** Pages open at the same time. The default is 4. Sites that are not on this machine always get one at a time. */
  concurrency?: number;
  /** Folder for the results. The default is .akshar next to the config file. */
  out?: string;
}

/** Gives the config file types and completion. */
export const defineConfig = (config: AksharConfig): AksharConfig => config;

const steps = z.custom<Steps>((value) => typeof value === 'function', 'must be a function');
const values = z.record(z.string(), z.string()).optional();
const code = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/, 'must be a language code such as "hi"');
const provider = z.custom<Provider>(
  (value) =>
    typeof value === 'object' &&
    value !== null &&
    ['shorten', 'translateBack', 'compare'].every(
      (name) => typeof (value as Record<string, unknown>)[name] === 'function',
    ),
  'must be "claude" or an object with the functions shorten, translateBack and compare',
);
const profile = z
  .strictObject({
    name: z.enum(Object.keys(FONT_PROFILES) as [FontProfile, ...FontProfile[]]),
    viewports: z.array(z.string()).optional(),
    fonts: z.array(z.enum(NOTO_FAMILIES)).optional(),
  })
  .refine(({ name, fonts }) => name === 'low-end-android' || !fonts, {
    path: ['fonts'],
    error: 'can only be chosen for low-end-android. The other profiles have a fixed list.',
  })
  .transform(({ name, viewports, fonts }) => ({
    name,
    ...(viewports && { viewports }),
    fonts: fonts ? [...new Set([...BASE_FAMILIES, ...fonts])] : FONT_PROFILES[name],
  }));

const schema = z.strictObject({
  name: z.string().optional(),
  baseURL: z.url({ protocol: /^https?$/, error: 'must be an http or https address' }),
  server: z
    .strictObject({
      command: z.string(),
      cwd: z.string().optional(),
      timeout: z.number().optional(),
    })
    .optional(),
  routes: z
    .array(
      z.union([
        z.string().startsWith('/'),
        z.strictObject({
          path: z.string().startsWith('/'),
          name: z.string().optional(),
          states: z.array(z.strictObject({ name: z.string(), steps })).optional(),
        }),
      ]),
    )
    .default([]),
  storybook: z.url().optional(),
  languages: z.array(code).min(1),
  sourceLanguage: code.default('en'),
  switchLanguage: z.discriminatedUnion('by', [
    z.strictObject({ by: z.literal('query'), name: z.string(), values }),
    z.strictObject({ by: z.literal('path'), template: z.string().optional(), values }),
    z.strictObject({ by: z.literal('cookie'), name: z.string(), values }),
    z.strictObject({ by: z.literal('localStorage'), key: z.string(), values }),
    z.strictObject({ by: z.literal('header') }),
    z.strictObject({
      by: z.literal('steps'),
      steps: z.custom<(page: Page, language: string) => Promise<void>>(
        (value) => typeof value === 'function',
        'must be a function',
      ),
    }),
  ]),
  viewports: z
    .array(viewport.partial({ scale: true }))
    .min(1)
    .default([
      { name: 'phone-small', width: 360, height: 800 },
      { name: 'phone', width: 390, height: 844 },
      { name: 'desktop', width: 1280, height: 800 },
    ])
    .transform((list) => list.map((item) => ({ scale: item.width < 600 ? 2 : 1, ...item }))),
  engines: z
    .array(z.enum(['chromium', 'firefox', 'webkit']))
    .min(1)
    .default(['chromium']),
  fontProfiles: z
    .array(z.preprocess((item) => (typeof item === 'string' ? { name: item } : item), profile))
    .min(1)
    .default([{ name: 'noto', fonts: FONT_PROFILES.noto }]),
  ready: z.string().optional(),
  keyAttribute: z.string().optional(),
  stableAttributes: z.array(z.string()).default(['data-testid', 'data-test', 'data-cy']),
  messages: z.string().includes('{language}').optional(),
  code: z.array(z.string()).default([]),
  codeURL: z.string().includes('{file}').optional(),
  allowWords: z.array(z.string()).default([]),
  baseline: z.string().default('akshar.baseline.json'),
  fixer: z
    .strictObject({
      provider: z.union([z.literal('claude'), provider]),
      model: z.string().min(1).optional(),
      glossary: z.record(z.string(), z.record(z.string(), z.string())).default({}),
      tone: z.string().optional(),
    })
    .refine((fixer) => fixer.provider !== 'claude' || fixer.model !== undefined, {
      path: ['model'],
      error: 'is missing. Name a model of the Claude API.',
    })
    .optional(),
  now: z.iso.datetime({ offset: true }).optional(),
  colorScheme: z.enum(['light', 'dark']).default('light'),
  concurrency: z.int().min(1).max(16).default(4),
  out: z.string().default('.akshar'),
});

export type ResolvedConfig = z.infer<typeof schema> & { folder: string };

/** Checks a config and fills in the defaults. Paths are resolved against `folder`. */
export function resolveConfig(config: unknown, folder: string): ResolvedConfig {
  const result = schema.safeParse(config);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join('.') || 'config'}: ${issue.message}`,
    );
    throw new Error(`The config has a problem:\n${problems.join('\n')}`);
  }
  const { data } = result;
  if (data.routes.length === 0 && !data.storybook) {
    throw new Error('The config needs at least one route, or a Storybook address.');
  }
  for (const [index, profile] of data.fontProfiles.entries()) {
    if (data.fontProfiles.findIndex(({ name }) => name === profile.name) < index) {
      throw new Error(`fontProfiles: "${profile.name}" is there twice.`);
    }
    for (const name of profile.viewports ?? []) {
      if (!data.viewports.some((item) => item.name === name)) {
        throw new Error(`fontProfiles: there is no viewport called "${name}".`);
      }
    }
  }
  const languages = data.languages.filter((language) => language !== data.sourceLanguage);
  const [out, baseline] = [resolve(folder, data.out), resolve(folder, data.baseline)];
  return { ...data, languages, folder, out, baseline };
}

export async function loadConfig(path: string): Promise<ResolvedConfig> {
  const file = resolve(path);
  if (!(await stat(file).catch(() => undefined))) {
    throw new Error(`There is no config file at ${file}.`);
  }
  // Node runs TypeScript files directly, so the config needs no build step.
  const module = (await import(pathToFileURL(file).href)) as { default?: unknown };
  if (!module.default) throw new Error(`${file} has no default export.`);
  return resolveConfig(module.default, dirname(file));
}

/** Changes when anything changes that decides what a run captures. */
export function configHash(config: ResolvedConfig, mode: string): string {
  const { concurrency: _, out: __, folder: ___, server: ____, ...others } = config;
  const { code: _____, codeURL: ______, fixer: _______, baseline: ________, ...rest } = others;
  const text = JSON.stringify([SCHEMA_VERSION, mode, rest], (_key, value: unknown) =>
    typeof value === 'function' ? String(value) : value,
  );
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}
