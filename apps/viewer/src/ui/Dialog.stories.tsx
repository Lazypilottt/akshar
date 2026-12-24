import type { Meta, StoryObj } from '@storybook/react-vite';
import { Dialog } from './Dialog';

export default { title: 'Components/Dialog', component: Dialog } satisfies Meta<typeof Dialog>;

export const Open: StoryObj = {
  render: () => (
    <Dialog open onOpenChange={() => undefined} title="Accept this finding">
      <p>Accepted findings stay in the baseline until the date you set.</p>
    </Dialog>
  ),
};
export const LongContent: StoryObj = {
  render: () => (
    <Dialog open onOpenChange={() => undefined} title="Languages in this run">
      <ul>
        {Array.from({ length: 40 }, (_, i) => (
          <li key={i}>Screen {i + 1}: checked in 12 languages</li>
        ))}
      </ul>
    </Dialog>
  ),
};
