import { useId, useState } from 'react';
import { useT } from '../i18n';
import { Kbd } from '../ui';
import { Dialog } from '../ui/Dialog';
import { setSingleKeys, SHORTCUTS, singleKeysEnabled, type ShortcutId } from './shortcuts';
import styles from './ShortcutsSheet.module.css';

export function ShortcutsSheet({
  without = [],
  ...props
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Shortcuts to views that this report does not have. */
  without?: ShortcutId[];
}) {
  const t = useT();
  const id = useId();
  const [enabled, setEnabled] = useState(singleKeysEnabled);
  const shown = SHORTCUTS.filter(({ id }) => !without.includes(id));
  const groups = [...new Set(shown.map((shortcut) => shortcut.group))];
  return (
    <Dialog title={t('shortcuts.title')} {...props}>
      {groups.map((group) => (
        <section key={group} className={styles.group}>
          <h3 className={styles.heading}>{t(group)}</h3>
          <ul>
            {shown
              .filter((shortcut) => shortcut.group === group)
              .map((shortcut) => (
                <li key={shortcut.id} className={styles.row}>
                  <span>{t(shortcut.label)}</span>
                  <Kbd keys={shortcut.keys} />
                </li>
              ))}
          </ul>
        </section>
      ))}
      <div className={styles.setting}>
        <input
          id={id}
          type="checkbox"
          checked={enabled}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            setEnabled(event.target.checked);
            setSingleKeys(event.target.checked);
          }}
        />
        <div>
          <label htmlFor={id}>{t('shortcuts.singleKeys')}</label>
          <p id={`${id}-hint`} className={styles.hint}>
            {t('shortcuts.singleKeysHint')}
          </p>
        </div>
      </div>
    </Dialog>
  );
}
