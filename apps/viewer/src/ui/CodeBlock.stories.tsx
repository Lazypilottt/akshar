import type { Meta, StoryObj } from '@storybook/react-vite';
import { CodeBlock } from './CodeBlock';

export default {
  title: 'Components/CodeBlock',
  component: CodeBlock,
  args: { label: 'Copy the CSS', copied: 'CSS copied' },
} satisfies Meta<typeof CodeBlock>;

export const Rule: StoryObj<typeof CodeBlock> = {
  args: {
    code: `[data-i18n="profile.signOut"] {\n  width: fit-content;\n  min-width: 86px;\n  max-width: 100%;\n}`,
  },
};
export const LongLine: StoryObj<typeof CodeBlock> = {
  args: {
    code: `[data-i18n="done.title"]:lang(ml) {\n  font-family: "Noto Sans Malayalam", "Bazaar Plain", "Bazaar Display", sans-serif;\n}`,
  },
};
