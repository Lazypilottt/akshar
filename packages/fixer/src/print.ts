import type { CssRule } from '@akshar/capture/schema';

/** A rule as people write it in a style sheet. */
export const printRule = ({ selector, declarations }: CssRule) =>
  `${selector} {\n${declarations.map(({ property, value }) => `  ${property}: ${value};\n`).join('')}}`;
