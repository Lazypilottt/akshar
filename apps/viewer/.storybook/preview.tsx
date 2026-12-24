import type { Preview } from '@storybook/react-vite';
import { useEffect } from 'react';
import { I18nProvider } from '../src/i18n';
import { TooltipProvider } from '../src/ui';
import '../src/design/fonts.css';
import '../src/design/tokens.css';
import '../src/design/base.css';

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Colour theme',
      toolbar: { icon: 'contrast', items: ['light', 'dark'], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: 'light' },
  parameters: { layout: 'padded', controls: { disable: true } },
  decorators: [
    (Story, { globals }) => {
      const theme = String(globals['theme']);
      useEffect(() => {
        document.documentElement.dataset['theme'] = theme;
      }, [theme]);
      return (
        <I18nProvider locale="en">
          <TooltipProvider>
            <Story />
          </TooltipProvider>
        </I18nProvider>
      );
    },
  ],
};
export default preview;
