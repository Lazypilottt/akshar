/** Reads the settings out of the source of @akshar/capture: names, types and comments. */
import source from '../../../../packages/capture/src/config.ts?raw';

export interface Setting {
  name: string;
  type: string;
  text: string;
  required: boolean;
}

const start = source.indexOf('export interface AksharConfig {');
const block = source.slice(start, source.indexOf('\n}\n', start));

const comment = (raw = '') =>
  raw
    .replace(/^\s*\/\*\*|\*\/\s*$/g, '')
    .replace(/^\s*\* ?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A few types have names that say nothing outside the source code. */
const NAMES: [RegExp, string][] = [
  [/\{ command: string; cwd\?: string; timeout\?: number \}/, '{ command, cwd?, timeout? }'],
  [/\(Omit<Viewport, 'scale'> & \{ scale\?: number \}\)\[\]/, '{ name, width, height, scale? }[]'],
  [/\(string \| RouteConfig\)\[\]/, '(string | { path, name?, states? })[]'],
  [/^LanguageSwitch$/, '{ by, … }'],
  [/^Engine\[\]$/, "('chromium' | 'firefox' | 'webkit')[]"],
  [/^\(FontProfile \| FontProfileChoice\)\[\]$/, '(string | { name, viewports?, fonts? })[]'],
  [/^FixerConfig$/, '{ provider, model?, glossary?, tone? }'],
];

function* read(lines: string[]): Generator<Setting> {
  let before = '';
  for (const line of lines) {
    const property = /^ {2}(\w+)(\??): (.*);$/.exec(line);
    if (!property) {
      before += `${line}\n`;
      continue;
    }
    const [, name = '', optional, type = ''] = property;
    yield {
      name,
      type: NAMES.reduce((text, [pattern, short]) => text.replace(pattern, short), type),
      text: comment(before),
      required: !optional,
    };
    before = '';
  }
}

export const settings = new Map(
  [...read(block.split('\n').slice(1))].map((setting) => [setting.name, setting]),
);
