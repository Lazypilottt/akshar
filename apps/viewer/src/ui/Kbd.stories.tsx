import type { Meta, StoryObj } from '@storybook/react-vite';
import { Kbd } from './Kbd';
import { Row } from './Row';

export default { title: 'Components/Kbd', component: Kbd } satisfies Meta<typeof Kbd>;

export const Kinds: StoryObj = {
  render: () => (
    <Row>
      <Kbd keys="j" />
      <Kbd keys="g w" />
      <Kbd keys="mod+k" />
      <Kbd keys="left" />
    </Row>
  ),
};
