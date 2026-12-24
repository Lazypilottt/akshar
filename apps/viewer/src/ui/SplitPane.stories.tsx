import type { Meta, StoryObj } from '@storybook/react-vite';
import { SplitPane } from './SplitPane';

export default { title: 'Components/Split pane', component: SplitPane } satisfies Meta<
  typeof SplitPane
>;

export const Default: StoryObj = {
  render: () => (
    <div style={{ height: 'calc(4 * var(--space-16))' }}>
      <SplitPane
        label="Resize the findings panel"
        start={<p>The screenshot goes here.</p>}
        end={<p>The findings of this screen go here.</p>}
      />
    </div>
  ),
};
