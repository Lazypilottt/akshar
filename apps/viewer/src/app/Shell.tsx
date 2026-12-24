import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { CircleHelp, Grid3x3, List, Moon, Search, Sun } from 'lucide-react';
import { useState } from 'react';
import { useT } from '../i18n';
import { CommandPalette, IconButton, type CommandItem } from '../ui';
import { Logo } from './Logo';
import { ShortcutsSheet } from './ShortcutsSheet';
import { keysFor, useShortcuts } from './shortcuts';
import { useTheme } from './theme';
import styles from './Shell.module.css';

const VIEWS = [
  { id: 'wall', to: '/', label: 'nav.wall', icon: <Grid3x3 /> },
  { id: 'findings', to: '/findings', label: 'nav.findings', icon: <List /> },
] as const;

export function Shell() {
  const t = useT();
  const navigate = useNavigate();
  const [theme, toggleTheme] = useTheme();
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const go = (to: (typeof VIEWS)[number]['to']) => void navigate({ to });
  const themeLabel = t(theme === 'dark' ? 'theme.toLight' : 'theme.toDark');

  useShortcuts({
    palette: () => setPalette((open) => !open),
    help: () => setHelp(true),
    wall: () => go('/'),
    findings: () => go('/findings'),
  });

  const commands: CommandItem[] = [
    ...VIEWS.map((view) => ({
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
        <Link to="/" className={styles.brand} activeProps={{}}>
          <Logo className={styles.mark!} />
          <span className={styles.word}>Akshar</span>
        </Link>
        <nav className={styles.nav} aria-label={t('nav.label')}>
          {VIEWS.map((view) => (
            <Link
              key={view.id}
              to={view.to}
              className={styles.link}
              activeOptions={{ exact: view.to === '/', includeSearch: false }}
            >
              {t(view.label)}
            </Link>
          ))}
        </nav>
        <div className={styles.actions}>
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
      <CommandPalette open={palette} onOpenChange={setPalette} items={commands} />
      <ShortcutsSheet open={help} onOpenChange={setHelp} />
    </div>
  );
}
