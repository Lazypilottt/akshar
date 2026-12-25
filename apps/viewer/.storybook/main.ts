import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.tsx'],
  // The small reports that "pnpm sample-report" makes: real pictures for the big views.
  staticDirs: [
    { from: '../.akshar/report/data', to: '/sample' },
    { from: '../.akshar/browsers/report/data', to: '/browsers' },
    { from: '../.akshar/compare/report/data', to: '/compared' },
  ],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
};
export default config;
