import type { Meta, StoryObj } from '@storybook/react-vite';
import { Row } from './Row';
import { Skeleton } from './Skeleton';

export default { title: 'Components/Skeleton', component: Skeleton } satisfies Meta<
  typeof Skeleton
>;

export const Lines: StoryObj = {
  render: () => (
    <Row column>
      <Skeleton width="40%" height="var(--space-6)" />
      <Skeleton height="var(--space-4)" />
      <Skeleton width="80%" height="var(--space-4)" />
    </Row>
  ),
};
