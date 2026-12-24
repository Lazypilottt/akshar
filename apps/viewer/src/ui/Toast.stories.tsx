import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { ToastProvider, useToast } from './Toast';

export default { title: 'Components/Toast', component: ToastProvider } satisfies Meta<
  typeof ToastProvider
>;

export const Showing: StoryObj = {
  render: () => (
    <ToastProvider initial={['Selector copied', 'Link to this finding copied']}>
      <p>Messages appear in the corner and leave after five seconds.</p>
    </ToastProvider>
  ),
};
function Trigger() {
  const show = useToast();
  return <Button onClick={() => show('Selector copied')}>Copy the selector</Button>;
}
export const Idle: StoryObj = {
  render: () => (
    <ToastProvider>
      <Trigger />
    </ToastProvider>
  ),
};
