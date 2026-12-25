import type { Findings, Shaping } from '@akshar/capture/schema';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { Finding } from '../report/model';
import { MicroscopeDialog } from './Microscope';

/** Every state of the Microscope. The shapes come from "pnpm sample-report". */
export default { title: 'App/Microscope' } satisfies Meta;

function Live({
  file,
  finding,
  start = 0,
}: {
  file: Shaping | null | undefined;
  finding: Finding;
  start?: number;
}) {
  const [{ chosen, step }, setChoice] = useState({ chosen: 'main', step: start });
  return (
    <MicroscopeDialog
      {...{ file, finding, chosen, step }}
      onChange={(syllable, next) => setChoice({ chosen: syllable, step: next })}
      onClose={() => undefined}
    />
  );
}

/** One finding of the sample report, by its message and language. */
const sample = (
  language: string,
  message: string,
  start: number,
  change: (file: Shaping) => Shaping | null | undefined = (file) => file,
): StoryObj => ({
  loaders: [
    async () => {
      const read = async <T,>(name: string) =>
        (await (await fetch(`sample/${name}.json`)).json()) as T;
      const { findings } = await read<Findings>('findings');
      const finding = findings.find(
        (item) => item.language === language && item.message.id === message,
      );
      return { finding, file: change(await read<Shaping>(`shaping/${language}`)) };
    },
  ],
  render: (_, { loaded }) => (
    <Live
      file={loaded['file'] as Shaping}
      finding={loaded['finding'] as Finding}
      start={start - 1}
    />
  ),
});

export const Characters = sample('te', 'broken-syllable.code', 1);
export const ChangedOrder = sample('te', 'broken-syllable.code', 3);
export const JoinedShapes = sample('te', 'broken-syllable.code', 4);
export const InPlace = sample('te', 'broken-syllable.code', 6);
export const Urdu = sample('ur', 'broken-syllable.code', 4);
export const DottedCircle = sample('hi', 'shaping.loose-mark', 2);
export const MissingCharacters = sample('te', 'missing-glyphs.boxes', 2);
/** Firefox and WebKit do not say which font of the system they used. */
export const UnknownFont = sample('hi', 'overflow.cut', 1, (file) => ({
  ...file,
  syllables: file.syllables.map(({ font: _, ...syllable }) => ({ ...syllable, steps: [] })),
}));
export const Loading = sample('hi', 'overflow.cut', 1, () => undefined);
export const OldReport = sample('hi', 'overflow.cut', 1, () => null);
