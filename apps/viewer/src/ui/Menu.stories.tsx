import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from './Button';
import { ChoiceMenu } from './Menu';

export default { title: 'Components/Choice menu', component: ChoiceMenu } satisfies Meta<
  typeof ChoiceMenu
>;

function Sizes({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [value, setValue] = useState('phone');
  return (
    <ChoiceMenu
      label="Size of the screen"
      trigger={<Button>Size of the screen</Button>}
      value={value}
      choices={[
        { value: 'phone', label: 'Phone, 360 px' },
        { value: 'tablet', label: 'Tablet, 820 px' },
        { value: 'desktop', label: 'Desktop, 1440 px' },
      ]}
      onChange={setValue}
      defaultOpen={defaultOpen}
    />
  );
}

export const Open: StoryObj = { render: () => <Sizes defaultOpen /> };
export const Closed: StoryObj = { render: () => <Sizes /> };
