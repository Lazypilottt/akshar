import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createAppRouter } from './app/router';
import { installShortcuts } from './app/shortcuts';
import { applyTheme } from './app/theme';
import { createTranslate, I18nProvider, loadTranslate, storedLocale, type Translate } from './i18n';
import { ReportProvider } from './report/context';
import { ToastProvider, TooltipProvider } from './ui';
import './design/fonts.css';
import './design/tokens.css';
import './design/base.css';

applyTheme();
installShortcuts();

const show = (translate: Translate) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <I18nProvider initial={translate}>
        <TooltipProvider>
          <ToastProvider>
            <ReportProvider>
              <RouterProvider router={createAppRouter()} />
            </ReportProvider>
          </ToastProvider>
        </TooltipProvider>
      </I18nProvider>
    </StrictMode>,
  );

// The reader sees the report in their language from the start, or in English if that fails.
void loadTranslate(storedLocale())
  .catch(() => createTranslate('en'))
  .then(show);
