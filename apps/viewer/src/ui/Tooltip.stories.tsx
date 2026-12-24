import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { Tooltip } from './Tooltip';

export default { title: 'Components/Tooltip', component: Tooltip } satisfies Meta<typeof Tooltip>;

export const Open: StoryObj = {
  render: () => (
    <div style={{ padding: 'var(--space-12)' }}>
      <Tooltip content="Next finding" shortcut="j" defaultOpen>
        <Button>Next</Button>
      </Tooltip>
    </div>
  ),
};
