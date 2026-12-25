import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createAppRouter } from './app/router';
import { installShortcuts } from './app/shortcuts';
import { applyTheme } from './app/theme';
import { I18nProvider } from './i18n';
import { ReportProvider } from './report/context';
import { ToastProvider, TooltipProvider } from './ui';
import './design/fonts.css';
import './design/tokens.css';
import './design/base.css';

applyTheme();
installShortcuts();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider locale="en">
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
