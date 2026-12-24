import type { Meta, StoryObj } from '@storybook/react-vite';
import { Tabs } from './Tabs';

export default { title: 'Components/Tabs', component: Tabs } satisfies Meta<typeof Tabs>;

const items = [
  { value: 'cause', label: 'Cause', content: 'The button is 32 px tall. The text needs 41 px.' },
  { value: 'evidence', label: 'Evidence', content: 'Line box, clip box and ink bounds.' },
  { value: 'fix', label: 'Fix', content: 'Use min-height instead of height.' },
];

export const Default: StoryObj = { render: () => <Tabs label="Finding" items={items} /> };
export const WithDisabledTab: StoryObj = {
  render: () => (
    <Tabs
      label="Finding"
      defaultValue="evidence"
      items={items.map((item) => ({ ...item, disabled: item.value === 'fix' }))}
    />
  ),
};
