/**
 * The artifact format. A run is a folder with `run.json`, one capture file per screen, the
 * screenshots, `findings.json`, `fixes.json`, one file per language in `shaping`, and `code.json`
 * when the config names the source code. These definitions are the single source: the JSON Schema
 * files in ../schema are generated from them (pnpm gen), and the TypeScript types below as well.
 */
import { z } from 'zod';
import { FAILURE_CLASSES, SCHEMA_VERSION, SEVERITIES } from './kinds';

export { FAILURE_CLASSES, SCHEMA_VERSION, SEVERITIES };

const version = z
  .string()
  .regex(/^1\.\d+$/, 'This file was made by a different version of Akshar.');

/** CSS pixels, measured from the top left corner of the page. */
export const rect = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const engine = z.enum(['chromium', 'firefox', 'webkit']);
export const viewport = z.object({
  name: z.string(),
  width: z.int().positive(),
  height: z.int().positive(),
  /** Screenshot pixels per CSS pixel. */
  scale: z.number().positive(),
});

export const route = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
  /** Set when steps were played after the page opened, for example an open menu. */
  state: z.string().optional(),
});

export const screen = z.object({
  id: z.string(),
  route: z.string(),
  language: z.string(),
  viewport: z.string(),
  engine,
  fonts: z.string().describe('The font profile the browser ran with'),
  url: z.string(),
  status: z.enum(['ok', 'failed']),
  error: z.string().optional(),
  capture: z.string().optional(),
  screenshot: z.string().optional(),
  width: z.number(),
  height: z.number(),
  /** Set when the page was too tall for one image and the end is missing. */
  cropped: z.boolean().optional(),
  texts: z.int(),
});

export const run = z.object({
  schemaVersion: version,
  name: z.string(),
  mode: z.enum(['translations', 'pseudo']),
  /** Names and words that may stay in Latin letters. */
  allowWords: z.array(z.string()),
  /** Hash of everything that decides the result, used to continue an interrupted run. */
  configHash: z.string(),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().optional(),
  baseURL: z.string(),
  sourceLanguage: z.string(),
  languages: z.array(z.string()),
  viewports: z.array(viewport),
  engines: z.array(z.object({ name: engine, version: z.string() })),
  fontProfiles: z.array(z.string()),
  /** System fonts that drew text, by PostScript name, with their copy in the run folder. */
  systemFonts: z.record(z.string(), z.string()),
  /**
   * The characters that the system fonts of a profile have, as a unicode-range. Only in runs with
   * Firefox or WebKit, which do not say which font they used.
   */
  systemCharacters: z.record(z.string(), z.string()).default({}),
  /** Copies of the translation files, by language: one list of keys and texts each. */
  messages: z.record(z.string(), z.string()).default({}),
  routes: z.array(route),
  screens: z.array(screen),
});

export const line = z.object({
  box: rect,
  /** UTF-16 offsets into the text. */
  start: z.int(),
  end: z.int(),
});

/** Sizes that the style sheet gives in pixels. Firefox does not tell the width and height. */
const fixedSize = z
  .object({
    width: z.number(),
    height: z.number(),
    maxWidth: z.number(),
    maxHeight: z.number(),
  })
  .partial()
  .optional();

const edges = z.object({
  from: z.number(),
  to: z.number(),
  selector: z.string(),
  fixed: fixedSize,
});

const container = z.object({
  box: rect.describe('The border box, or everything that can be scrolled to in it'),
  inner: rect.describe('The room for content: without borders and padding'),
  selector: z.string(),
  fixed: fixedSize,
});

export const textStyle = z.object({
  fontFamily: z.string(),
  fontSize: z.number(),
  fontWeight: z.string(),
  fontStyle: z.string(),
  lineHeight: z.number().describe('In pixels; "normal" is resolved from the font'),
  letterSpacing: z.string(),
  textTransform: z.string(),
  textOverflow: z.string(),
  whiteSpace: z.string(),
  wordBreak: z.string(),
  overflowWrap: z.string(),
  hyphens: z.string(),
});

export const text = z.object({
  index: z.int(),
  text: z.string().describe('White space is collapsed the way the browser draws it'),
  /** Where the text comes from. Placeholders and button values have no line boxes. */
  kind: z.enum(['text', 'placeholder', 'value']),
  selector: z.string(),
  key: z.string().optional().describe('Message key, when the app marks it with an attribute'),
  tag: z.string(),
  role: z.enum(['heading', 'button', 'link', 'label', 'field', 'item', 'text']),
  lang: z.string(),
  asIs: z.literal(true).optional().describe('Code, a key, or a phrase with translate="no"'),
  dir: z.enum(['ltr', 'rtl']),
  box: rect,
  lines: z.array(line),
  /** Distance from the top of a line box to its baseline, and below it, in the primary font. */
  ascent: z.number(),
  descent: z.number(),
  /** The tightest area outside which the text is cut off, per axis. */
  clipX: edges.optional(),
  clipY: edges.optional(),
  /** The nearest block around the text, and the nearest box that a reader can see. */
  frame: container.optional(),
  panel: container.optional(),
  /** Set when the browser shortened the text with an ellipsis: how much of it is visible. */
  visibleEnd: z.int().optional(),
  style: textStyle,
  fonts: z.array(
    z.object({
      family: z.string(),
      postScriptName: z.string(),
      source: z.enum(['web', 'system']),
      glyphs: z.int(),
    }),
  ),
});

export const fontFace = z.object({
  family: z.string(),
  weight: z.string(),
  style: z.string(),
  unicodeRange: z.string(),
  url: z.string(),
  file: z.string().optional().describe('Copy of the font file in the run folder'),
});

export const capture = z.object({
  schemaVersion: version,
  screen: z.string(),
  title: z.string(),
  lang: z.string(),
  dir: z.string(),
  width: z.number(),
  height: z.number(),
  fontFaces: z.array(fontFace),
  texts: z.array(text),
});

export const failureClass = z.enum(FAILURE_CLASSES);

export const severity = z.enum(SEVERITIES);

/** A sentence from the message catalogue, so that a report can be read in any language. */
export const message = z.object({
  id: z.string(),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
});

/** A line in the source code or in a translation file. */
export const codePlace = z.object({
  file: z.string().describe('Path from the folder of the config file'),
  line: z.int(),
  url: z.string().optional().describe('Address of the line, for example on GitHub'),
});

/** One part of a text that code puts together. */
export const codePart = z.object({
  /** The message, or several of which one is shown. */
  keys: z.array(z.string()).optional(),
  text: z.string().optional(),
  /** Name of a value that is only known when the app runs. */
  value: z.string().optional(),
  optional: z.literal(true).optional(),
});

/** What the source code and the translation files alone tell about a text. */
export const codeProblem = z.object({
  place: codePlace,
  severity,
  /** Whether it is a mistake on any screen. If not, it counts only where a screen shows it. */
  certain: z.boolean(),
  /**
   * The parts that readers see one after the other. Each list is one text on the screen. Missing
   * for mistakes in a translation file.
   */
  runs: z.array(z.array(codePart)).optional(),
  /** The message in a translation file, and the language of that file. */
  key: z.string().optional(),
  language: z.string().optional(),
  /** The whole text in the source language. */
  text: z.string(),
  message,
});

export const code = z.object({
  schemaVersion: version,
  problems: z.array(codeProblem),
});

export const finding = z.object({
  /** Fingerprint: stays the same when only pixel positions change. */
  id: z.string(),
  class: failureClass,
  severity,
  route: z.string(),
  language: z.string(),
  selector: z.string(),
  key: z.string().optional(),
  text: z.string(),
  /** The same place in the source language. */
  sourceText: z.string().optional(),
  /** Where the code or the translation file causes it. */
  code: codePlace.optional(),
  message,
  /** The message in English. */
  title: z.string(),
  cause: z.string(),
  fix: z.string(),
  /** Every screen and place where it happens, worst first. */
  occurrences: z.array(
    z.object({
      screen: z.string(),
      /** Index of the text in the capture. */
      text: z.int(),
      area: rect.describe('The part of the page that is affected'),
      severity,
      message,
    }),
  ),
});

/** A mistake in the code that no screen of the run shows. */
export const codeFinding = finding
  .pick({ id: true, class: true, severity: true, key: true, text: true, message: true })
  .extend({
    code: codePlace,
    /** The language of the translation file. Missing for source code. */
    language: z.string().optional(),
    title: z.string(),
    cause: z.string(),
    fix: z.string(),
  });

export const findings = z.object({
  schemaVersion: version,
  findings: z.array(finding),
  inCode: z.array(codeFinding).default([]),
});

/** Known findings that a team accepts for a while. People may edit this file. */
export const baseline = z.object({
  schemaVersion: version,
  accepted: z.array(
    z.object({
      /** Fingerprint of the finding. */
      id: z.string(),
      class: failureClass,
      /** Accepted up to here. When the finding gets worse, it counts again. */
      severity,
      /** Missing for findings in the code that no screen shows. */
      route: z.string().optional(),
      language: z.string().optional(),
      title: z.string(),
      reason: z.string().trim().min(1, 'must say why the finding is accepted'),
      until: z.iso.date('must be a date such as 2027-01-31').describe('The last day'),
    }),
  ),
});

/** What became of one finding between two runs. */
export const change = z.object({
  id: z.string(),
  /** "unchecked": it was there, and a screen that had it is missing in the newer run. */
  status: z.enum(['new', 'worse', 'same', 'fixed', 'unchecked']),
  severity,
  /** The severity in the earlier run, when it is worse now. */
  was: severity.optional(),
  accepted: z.object({ reason: z.string(), until: z.iso.date() }).optional(),
  /** The day until which it was accepted is over. */
  expired: z.literal(true).optional(),
  /** Whether it is a reason to stop a build. */
  fails: z.literal(true).optional(),
});

/** The difference between a run and an earlier one. New ones first, then the worst. */
export const comparison = z.object({
  schemaVersion: version,
  /** Missing when there is no earlier run. Then every finding is new. */
  before: z.object({ name: z.string(), startedAt: z.iso.datetime() }).optional(),
  failOn: severity.optional(),
  changes: z.array(change),
});

/** A rule for the style sheet of the app. */
export const cssRule = z.object({
  selector: z.string(),
  declarations: z.array(z.object({ property: z.string(), value: z.string() })),
});

/** The style that takes the cause of a finding away, made from fixed rules. */
export const cssFix = z.object({
  /** Fingerprint of the finding. */
  finding: z.string(),
  rules: z.array(cssRule),
  reasons: z.array(message),
});

/** How a text compares with the original, after translating it back. */
export const meaning = z.enum(['same', 'close', 'different']);

/** What a text needs and what there is, at the place that is hardest to fit. */
export const size = z.object({
  need: z.number(),
  room: z.number(),
  unit: z.enum(['px', 'lines']),
});

/** Shorter texts for one message, measured with the fonts of the app. */
export const translationFix = z.object({
  language: z.string(),
  key: z.string(),
  /** Fingerprints of the findings that they fix. */
  findings: z.array(z.string()),
  /** The message in the source language, and its translation now. */
  source: z.string(),
  current: z.string(),
  size,
  /** Those that fit everywhere, best first. */
  candidates: z.array(
    z.object({
      text: z.string(),
      size,
      meaning: meaning.exclude(['different']),
      /** The text translated back, by someone who did not see the original. */
      back: z.string(),
    }),
  ),
  /** How many others there were, by what is wrong with them. */
  dropped: z.object({
    wide: z.int().describe('Does not fit either'),
    broken: z.int().describe('Lost a placeholder, or has mistakes in its letters'),
    meaning: z.int().describe('Says something else'),
  }),
});

export const fixes = z.object({
  schemaVersion: version,
  css: z.array(cssFix),
  /** Who suggested the translations. Missing when nobody was asked. */
  provider: z.object({ name: z.string(), model: z.string().optional() }).optional(),
  translations: z.array(translationFix).default([]),
});

/** The translations that a person accepted in the report. */
export const patch = z.object({
  schemaVersion: version,
  /** Name of the app. */
  name: z.string(),
  changes: z.array(
    z.object({
      language: z.string(),
      key: z.string(),
      from: z.string().describe('The translation that the report was made with'),
      to: z.string(),
    }),
  ),
});

export const characterRole = z.enum([
  'consonant',
  'vowel',
  'vowel-sign',
  'virama',
  'nukta',
  'mark',
  'joiner',
  'letter',
  'other',
]);

export const stepKind = z.enum([
  'characters',
  'split',
  'combine',
  'syllable',
  'circle',
  'reorder',
  'substitute',
  'place',
]);

/** How the fonts build the syllables that the findings of one language quote. */
export const shaping = z.object({
  schemaVersion: version,
  language: z.string(),
  fonts: z.array(
    z.object({ family: z.string(), source: z.enum(['web', 'system']), unitsPerEm: z.number() }),
  ),
  /** Outlines of glyphs in font units, with y pointing up. Only of those that the steps show. */
  shapes: z.array(
    z.object({
      font: z.int().describe('Index of the font'),
      path: z.string(),
      /** The painted area: left, bottom, right and top. */
      ink: z.tuple([z.number(), z.number(), z.number(), z.number()]),
    }),
  ),
  syllables: z.array(
    z.object({
      text: z.string(),
      script: z.string(),
      characters: z.array(
        z.object({
          char: z.string(),
          role: characterRole,
          missing: z.literal(true).optional().describe('The font has only a box for it'),
        }),
      ),
      /** Missing when nobody knows which font the browser used. Then there are no steps either. */
      font: z.int().optional().describe('Index of the font'),
      steps: z.array(
        z.object({
          kind: stepKind,
          rules: z.array(z.string()).optional().describe('OpenType features'),
          glyphs: z.array(
            z.object({
              key: z.int().describe('Stays the same from step to step while the shape does'),
              shape: z.int().optional().describe('Index of the outline. Missing for joiners'),
              from: z.array(z.int()).describe('Keys of the shapes that it was made of'),
              of: z.array(z.int()).describe('Indexes of the characters that it stands for'),
              x: z.number().optional().describe('Place in the last step, in font sizes'),
              y: z.number().optional(),
            }),
          ),
        }),
      ),
    }),
  ),
  /** The syllables of each finding by its id, in the order of the text. */
  findings: z.record(
    z.string(),
    z.object({
      syllables: z.array(z.int()).describe('Indexes of the syllables'),
      start: z.int().describe('The place in the list of the one that matters most'),
    }),
  ),
});

export type { FailureClass, Severity } from './kinds';
export type Message = z.infer<typeof message>;
export type Shaping = z.infer<typeof shaping>;
export type CharacterRole = z.infer<typeof characterRole>;
export type StepKind = z.infer<typeof stepKind>;
export type Finding = z.infer<typeof finding>;
export type CodePlace = z.infer<typeof codePlace>;
export type CodePart = z.infer<typeof codePart>;
export type CodeProblem = z.infer<typeof codeProblem>;
export type Code = z.infer<typeof code>;
export type CodeFinding = z.infer<typeof codeFinding>;
export type Findings = z.infer<typeof findings>;
export type CssRule = z.infer<typeof cssRule>;
export type CssFix = z.infer<typeof cssFix>;
export type Meaning = z.infer<typeof meaning>;
export type Size = z.infer<typeof size>;
export type TranslationFix = z.infer<typeof translationFix>;
export type Fixes = z.infer<typeof fixes>;
export type Patch = z.infer<typeof patch>;
export type Rect = z.infer<typeof rect>;
export type Engine = z.infer<typeof engine>;
export type Viewport = z.infer<typeof viewport>;
export type Route = z.infer<typeof route>;
export type Screen = z.infer<typeof screen>;
export type Run = z.infer<typeof run>;
export type Line = z.infer<typeof line>;
export type CapturedText = z.infer<typeof text>;
export type FontFace = z.infer<typeof fontFace>;
export type Capture = z.infer<typeof capture>;
export type Baseline = z.infer<typeof baseline>;
export type Change = z.infer<typeof change>;
export type Comparison = z.infer<typeof comparison>;
