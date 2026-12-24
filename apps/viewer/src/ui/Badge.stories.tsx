import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from './Badge';
import { Row } from './Row';

export default { title: 'Components/Badge', component: Badge } satisfies Meta<typeof Badge>;

export const Tones: StoryObj = {
  render: () => (
    <Row>
      <Badge tone="critical">Critical</Badge>
      <Badge tone="major">Major</Badge>
      <Badge tone="minor">Minor</Badge>
      <Badge tone="good">No findings</Badge>
      <Badge tone="accent">New</Badge>
      <Badge>Chromium</Badge>
    </Row>
  ),
};
