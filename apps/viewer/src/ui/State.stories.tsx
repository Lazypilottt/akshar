import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { EmptyState, ErrorState } from './State';

export default { title: 'Components/States' } satisfies Meta;

export const Empty: StoryObj = {
  render: () => (
    <EmptyState title="No finding matches these filters" action={<Button>Clear filters</Button>}>
      <p>The run has 84 findings. Your filters hide all of them.</p>
    </EmptyState>
  ),
};
export const EmptyWithCommand: StoryObj = {
  render: () => (
    <EmptyState title="No report loaded" detail="akshar run && akshar report">
      <p>Run Akshar on your app, then build the report:</p>
    </EmptyState>
  ),
};
export const Error: StoryObj = {
  render: () => (
    <ErrorState
      title="This run was made by a newer version of Akshar"
      detail="Run format 2.0, this viewer reads 1.x"
      action={<Button>Try again</Button>}
    >
      <p>Build the report again with the version that made the run.</p>
    </ErrorState>
  ),
};
