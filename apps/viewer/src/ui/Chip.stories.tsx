import type { Meta, StoryObj } from '@storybook/react-vite';
import { SeverityMark } from './Badge';
import { Chip } from './Chip';
import { Row } from './Row';

export default { title: 'Components/Chip', component: Chip } satisfies Meta<typeof Chip>;
type Story = StoryObj;

export const States: Story = {
  render: () => (
    <Row>
      <Chip selected={false}>Tamil</Chip>
      <Chip selected>Hindi</Chip>
      <Chip selected={false} disabled>
        Odia
      </Chip>
    </Row>
  ),
};
export const WithCount: Story = {
  render: () => (
    <Row>
      <Chip selected={false} count={12} icon={<SeverityMark tone="critical" />}>
        Critical
      </Chip>
      <Chip selected count={7} icon={<SeverityMark tone="serious" />}>
        Serious
      </Chip>
      <Chip selected={false} count={0} disabled>
        Broken shaping
      </Chip>
    </Row>
  ),
};
