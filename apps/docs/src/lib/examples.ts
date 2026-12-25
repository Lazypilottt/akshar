/** The examples that scripts/site-examples.ts cuts out of real runs of the demo shop. */
import type { CssFix, Finding } from '@akshar/capture/schema';
import { renderMessage, renderReason } from '@akshar/checkers/messages';
import { getLanguage } from '@akshar/script';
import data from '../examples/examples.json';

const pictures = import.meta.glob<string>('../examples/pictures/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const picture = (name: string) => pictures[`../examples/pictures/${name}.webp`]!;

type Kind = Finding['class'];
type Stored = Omit<Finding, 'occurrences'> & {
  name: string;
  screen: string;
  width: number;
  height: number;
  area: { x: number; y: number; width: number; height: number };
  css?: CssFix;
};

export const examples = (data as unknown as Stored[]).map((stored) => ({
  ...stored,
  ...renderMessage(stored.message),
  languageName: getLanguage(stored.language)!.name,
  pictures: { broken: picture(`${stored.name}-broken`), fixed: picture(`${stored.name}-fixed`) },
  rules: stored.css?.rules
    .map(
      ({ selector, declarations }) =>
        `${selector} {\n${declarations.map(({ property, value }) => `  ${property}: ${value};\n`).join('')}}`,
    )
    .join('\n\n'),
  reason: stored.css?.reasons.map((reason) => renderReason(reason)).join(' '),
}));

export type Example = (typeof examples)[number];

export const examplesOf = (kind: Kind) => examples.filter((example) => example.class === kind);
