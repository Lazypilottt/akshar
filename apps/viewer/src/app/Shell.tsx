import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { CircleHelp, GitCompare, Grid3x3, List, Moon, Search, Sun } from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { useT } from '../i18n';
import { useReportSource } from '../report/context';
import type { Search as SearchState } from '../report/filters';
import { Badge, IconButton } from '../ui';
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

/** Filters stay when the reader changes the view; what belongs to one screen does not. */
const keepFilters = (search: SearchState): SearchState => {
  const { variant: _, finding: __, show: ___, ...rest } = search;
  return rest;
};

export function Shell() {
  const t = useT();
  const navigate = useNavigate();
  const [theme, toggleTheme] = useTheme();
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
        <div className={styles.actions}>
          {state.status === 'ready' && (
            <span className={styles.app}>
              {state.report.run.name}
              {state.report.run.mode === 'pseudo' && <Badge tone="accent">{t('run.stress')}</Badge>}
            </span>
          )}
          <IconButton
            label={t('palette.open')}
            shortcut={keysFor('palette')}
            onClick={() => setPalette(true)}
          >
            <Search />
          </IconButton>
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
        {help !== undefined && <ShortcutsSheet open={help} onOpenChange={setHelp} />}
      </Suspense>
    </div>
  );
}
