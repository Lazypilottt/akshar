import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Row } from './Row';
import { SearchField } from './SearchField';

export default { title: 'UI/Search field' } satisfies Meta;

function Example({ start }: { start: string }) {
  const [value, setValue] = useState(start);
  return <SearchField label="Search texts, keys and selectors" value={value} onChange={setValue} />;
}

export const States: StoryObj = {
  render: () => (
    <Row>
      <Example start="" />
      <Example start="प्रोफ़ाइल" />
    </Row>
  ),
};
