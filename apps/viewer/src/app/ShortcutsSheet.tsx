import { useId, useState } from 'react';
import { useT } from '../i18n';
import { Kbd } from '../ui';
import { Dialog } from '../ui/Dialog';
import { setSingleKeys, SHORTCUTS, singleKeysEnabled } from './shortcuts';
import styles from './ShortcutsSheet.module.css';

export function ShortcutsSheet(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const id = useId();
  const [enabled, setEnabled] = useState(singleKeysEnabled);
  const groups = [...new Set(SHORTCUTS.map((shortcut) => shortcut.group))];
  return (
    <Dialog title={t('shortcuts.title')} {...props}>
      {groups.map((group) => (
        <section key={group} className={styles.group}>
          <h3 className={styles.heading}>{t(group)}</h3>
          <ul>
            {SHORTCUTS.filter((shortcut) => shortcut.group === group).map((shortcut) => (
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
