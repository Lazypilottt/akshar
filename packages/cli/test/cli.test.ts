import { expect, it } from 'vitest';
import { createProgram } from '../src/cli';

it('lists its commands in the help text', () => {
  const help = createProgram().helpInformation();
  for (const name of ['run', 'report', 'eval', 'strings', 'fix', 'baseline', 'compare']) {
    expect(help).toMatch(new RegExp(`^\\s+${name}\\b`, 'm'));
  }
});
