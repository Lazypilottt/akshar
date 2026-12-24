import type { Meta, StoryObj } from '@storybook/react-vite';
import { ShortcutsSheet } from './ShortcutsSheet';

export default { title: 'App/Shortcuts sheet', component: ShortcutsSheet } satisfies Meta<
  typeof ShortcutsSheet
>;

export const Open: StoryObj = {
  render: () => <ShortcutsSheet open onOpenChange={() => undefined} />,
};
