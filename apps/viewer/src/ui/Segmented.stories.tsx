import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Segmented } from './Segmented';

export default { title: 'UI/Segmented' } satisfies Meta;

function Example() {
  const [value, setValue] = useState('worst');
  return (
    <Segmented
      label="Order of the screens"
      value={value}
      onValueChange={setValue}
      segments={[
        { value: 'worst', label: 'Worst first' },
        { value: 'app', label: 'As in the app' },
      ]}
    />
  );
}

export const TwoChoices: StoryObj = { render: () => <Example /> };
