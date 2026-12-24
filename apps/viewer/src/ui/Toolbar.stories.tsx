import type { Meta, StoryObj } from '@storybook/react-vite';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { IconButton } from './Button';
import { Toolbar, ToolbarItem, ToolbarSeparator } from './Toolbar';

export default { title: 'Components/Toolbar', component: Toolbar } satisfies Meta<typeof Toolbar>;

export const Default: StoryObj = {
  render: () => (
    <Toolbar label="Zoom">
      <ToolbarItem>
        <IconButton label="Zoom out">
          <ZoomOut />
        </IconButton>
      </ToolbarItem>
      <ToolbarItem>
        <IconButton label="Zoom in">
          <ZoomIn />
        </IconButton>
      </ToolbarItem>
      <ToolbarSeparator />
      <ToolbarItem>
        <IconButton label="Fit the whole wall">
          <Maximize />
        </IconButton>
      </ToolbarItem>
    </Toolbar>
  ),
};
