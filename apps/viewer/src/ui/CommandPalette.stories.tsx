import type { Meta, StoryObj } from '@storybook/react-vite';
import { Grid3x3, List, Moon } from 'lucide-react';
import { CommandPalette, type CommandItem } from './CommandPalette';

export default {
  title: 'Components/Command palette',
  component: CommandPalette,
} satisfies Meta<typeof CommandPalette>;

const run = () => undefined;
const items: CommandItem[] = [
  { id: 'wall', label: 'Wall', group: 'Views', icon: <Grid3x3 />, shortcut: 'g w', run },
  { id: 'list', label: 'Findings', group: 'Views', icon: <List />, shortcut: 'g f', run },
  { id: 'theme', label: 'Use the dark theme', group: 'Actions', icon: <Moon />, run },
];

export const Open: StoryObj = {
  render: () => <CommandPalette open onOpenChange={run} items={items} />,
};
export const NoMatch: StoryObj = {
  render: () => <CommandPalette open onOpenChange={run} items={[]} />,
};
