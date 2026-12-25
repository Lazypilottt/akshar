import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.tsx'],
  // The small report that "pnpm sample-report" makes: real pictures for the big views.
  staticDirs: [{ from: '../.akshar/report/data', to: '/sample' }],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
};
export default config;
