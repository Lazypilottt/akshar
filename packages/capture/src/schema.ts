/**
 * The artifact format. A run is a folder with `run.json`, one capture file per screen, the
 * screenshots, and `findings.json`. These definitions are the single source: the JSON Schema files
 * in ../schema are generated from them (pnpm gen), and the TypeScript types below as well.
 */
import { z } from 'zod';

/**
 * Raise the first number when older readers would misread a file, the second for additions.
 * Readers refuse a first number that they do not know.
 */
export const SCHEMA_VERSION = '1.0';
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
  routes: z.array(route),
  screens: z.array(screen),
});

export const line = z.object({
  box: rect,
  /** UTF-16 offsets into the text. */
  start: z.int(),
  end: z.int(),
});

const edges = z.object({ from: z.number(), to: z.number(), selector: z.string() });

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
  dir: z.enum(['ltr', 'rtl']),
  box: rect,
  lines: z.array(line),
  /** Distance from the top of a line box to its baseline, and below it, in the primary font. */
  ascent: z.number(),
  descent: z.number(),
  /** The tightest area outside which the text is cut off, per axis. */
  clipX: edges.optional(),
  clipY: edges.optional(),
  /** The nearest box around the text, which it should not run out of. */
  frame: z.object({ box: rect, selector: z.string(), painted: z.boolean() }).optional(),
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
