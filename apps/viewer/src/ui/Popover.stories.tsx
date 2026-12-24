import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { Popover } from './Popover';

export default { title: 'Components/Popover', component: Popover } satisfies Meta<typeof Popover>;

export const Open: StoryObj = {
  render: () => (
    <Popover label="About this run" defaultOpen trigger={<Button>About this run</Button>}>
      <p>Captured in Chromium at three sizes: 360, 390 and 1280 pixels wide.</p>
    </Popover>
  ),
};
export const Closed: StoryObj = {
  render: () => (
    <Popover label="About this run" trigger={<Button>About this run</Button>}>
      <p>Captured in Chromium.</p>
    </Popover>
  ),
};
