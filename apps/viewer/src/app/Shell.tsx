import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { CircleHelp, GitCompare, Grid3x3, Languages, List, Moon, Search, Sun } from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { LOCALES, useChooseLocale, useT, type Locale } from '../i18n';
import { useReportSource } from '../report/context';
import type { Search as SearchState } from '../report/filters';
import { nativeName } from '../report/names';
import { Quote } from '../report/say';
import { Badge, ChoiceMenu, IconButton, useToast } from '../ui';
import type { CommandItem } from '../ui/CommandPalette';
import { CommandPalette, loadRest, ShortcutsSheet } from './lazy';
import { Logo } from './Logo';
import { keysFor, useShortcuts } from './shortcuts';
import { useTheme } from './theme';
import styles from './Shell.module.css';

const VIEWS = [
  { id: 'wall', to: '/', label: 'nav.wall', icon: <Grid3x3 /> },
  { id: 'findings', to: '/findings', label: 'nav.findings', icon: <List /> },
  { id: 'compare', to: '/compare', label: 'nav.compare', icon: <GitCompare /> },
] as const;

const ENGLISH_NAMES: Record<Locale, string> = { en: 'English', hi: 'Hindi', ta: 'Tamil' };

/** Filters stay when the reader changes the view; what belongs to one screen does not. */
const keepFilters = (search: SearchState): SearchState => {
  const { variant: _, finding: __, show: ___, ...rest } = search;
  return rest;
};

export function Shell() {
  const t = useT();
  const navigate = useNavigate();
  const [theme, toggleTheme] = useTheme();
  const toast = useToast();
  const chooseLocale = useChooseLocale();
  const speak = (locale: Locale) =>
    void chooseLocale(locale).catch(() => toast(t('language.failed')));
  // Undefined until the first use, so that their code is not needed before.
  const [palette, setPalette] = useState<boolean>();
  const [help, setHelp] = useState<boolean>();
  const go = (to: (typeof VIEWS)[number]['to']) => void navigate({ to, search: keepFilters });
  const { state } = useReportSource();
  const { status } = state;
  useEffect(() => {
    if (status !== 'loading') loadRest();
  }, [status]);
  // Without an earlier run there is nothing to compare, so the view would only be in the way.
  const isCompared = state.status === 'ready' && state.report.comparison !== undefined;
  const views = VIEWS.filter(({ id }) => id !== 'compare' || isCompared);
  const themeLabel = t(theme === 'dark' ? 'theme.toLight' : 'theme.toDark');

  useShortcuts({
    palette: () => setPalette((open) => !open),
    help: () => setHelp(true),
    wall: () => go('/'),
    findings: () => go('/findings'),
    compare: () => go('/compare'),
  });

  const commands: CommandItem[] = [
    ...views.map((view) => ({
      id: view.id,
      label: t(view.label),
      group: t('palette.views'),
      icon: view.icon,
      shortcut: keysFor(view.id),
      run: () => go(view.to),
    })),
    {
      id: 'theme',
      label: themeLabel,
      group: t('palette.actions'),
      icon: theme === 'dark' ? <Sun /> : <Moon />,
      run: toggleTheme,
    },
    // Their ids are in English, so that they are also found by who cannot type the script.
    ...LOCALES.filter((locale) => locale !== t.locale).map((locale) => ({
      id: `language ${ENGLISH_NAMES[locale]}`,
      label: nativeName(locale),
      lang: locale,
      group: t('language.label'),
      icon: <Languages />,
      run: () => speak(locale),
    })),
    {
      id: 'help',
      label: t('shortcuts.title'),
      group: t('palette.actions'),
      icon: <CircleHelp />,
      shortcut: keysFor('help'),
      run: () => setHelp(true),
    },
  ];

  return (
    <div className={styles.shell}>
      <a
        className={styles.skip}
        href="#main"
        onClick={(event) => {
          // The address bar holds the view, so the link must not change the hash.
          event.preventDefault();
          document.querySelector<HTMLElement>('main h1')?.focus();
        }}
      >
        {t('skip.main')}
      </a>
      <header className={styles.bar}>
        <Link to="/" search={keepFilters} className={styles.brand} activeProps={{}}>
          <Logo className={styles.mark!} />
          <span className={styles.word}>Akshar</span>
        </Link>
        <nav className={styles.nav} aria-label={t('nav.label')}>
          {views.map((view) => (
            <Link
              key={view.id}
              to={view.to}
              search={keepFilters}
              className={styles.link}
              activeOptions={{ exact: view.to === '/', includeSearch: false }}
            >
              {t(view.label)}
            </Link>
          ))}
        </nav>
        <div className={styles.app}>
          {state.status === 'ready' && (
            <>
              <Quote>{state.report.run.name}</Quote>
              {state.report.run.mode === 'pseudo' && <Badge tone="accent">{t('run.stress')}</Badge>}
            </>
          )}
        </div>
        <div className={styles.actions}>
          <IconButton
            label={t('palette.open')}
            shortcut={keysFor('palette')}
            onClick={() => setPalette(true)}
          >
            <Search />
          </IconButton>
          <ChoiceMenu
            label={t('language.label')}
            trigger={
              <IconButton label={t('language.label')}>
                <Languages />
              </IconButton>
            }
            value={t.locale}
            choices={LOCALES.map((locale) => ({
              value: locale,
              label: <span lang={locale}>{nativeName(locale)}</span>,
            }))}
            onChange={(value) => speak(value as Locale)}
          />
          <IconButton label={themeLabel} onClick={toggleTheme}>
            {theme === 'dark' ? <Sun /> : <Moon />}
          </IconButton>
          <IconButton
            label={t('shortcuts.title')}
            shortcut={keysFor('help')}
            onClick={() => setHelp(true)}
          >
            <CircleHelp />
          </IconButton>
        </div>
      </header>
      <Outlet />
      <Suspense>
        {palette !== undefined && (
          <CommandPalette open={palette} onOpenChange={setPalette} items={commands} />
        )}
        {help !== undefined && (
          <ShortcutsSheet
            open={help}
            onOpenChange={setHelp}
            without={isCompared ? [] : ['compare']}
          />
        )}
      </Suspense>
    </div>
  );
}
