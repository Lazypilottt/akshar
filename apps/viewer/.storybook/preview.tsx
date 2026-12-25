import type { Preview } from '@storybook/react-vite';
import { useEffect } from 'react';
import { createTranslate, I18nProvider, LOCALES } from '../src/i18n';
import hi from '../src/i18n/hi';
import ta from '../src/i18n/ta';
import { TooltipProvider } from '../src/ui';
import '../src/design/fonts.css';
import '../src/design/tokens.css';
import '../src/design/base.css';

const TRANSLATES = {
  en: createTranslate('en'),
  hi: createTranslate('hi', hi),
  ta: createTranslate('ta', ta),
};

const preview: Preview = {
  globalTypes: {
    language: {
      description: 'Language of the viewer',
      toolbar: { icon: 'globe', items: [...LOCALES], dynamicTitle: true },
    },
    theme: {
      description: 'Colour theme',
      toolbar: { icon: 'contrast', items: ['light', 'dark'], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: 'light', language: 'en' },
  parameters: { layout: 'padded', controls: { disable: true } },
  decorators: [
    (Story, { globals }) => {
      const theme = String(globals['theme']);
      const language = globals['language'] as keyof typeof TRANSLATES;
      useEffect(() => {
        document.documentElement.dataset['theme'] = theme;
      }, [theme]);
      return (
        <I18nProvider key={language} initial={TRANSLATES[language]}>
          <TooltipProvider>
            <Story />
          </TooltipProvider>
        </I18nProvider>
      );
    },
  ],
};
export default preview;
