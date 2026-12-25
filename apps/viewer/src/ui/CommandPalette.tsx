import { Command, useCommandState } from 'cmdk';
import type { ReactNode } from 'react';
import { useT } from '../i18n';
import { Dialog } from './Dialog';
import { Kbd } from './Kbd';
import styles from './CommandPalette.module.css';

export interface CommandItem {
  id: string;
  label: string;
  /** The language of the label, when it is not that of the viewer. */
  lang?: string;
  group: string;
  icon?: ReactNode;
  shortcut?: string;
  run: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  items,
  initialSearch,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: CommandItem[];
  initialSearch?: string;
}) {
  const t = useT();
  const groups = [...new Set(items.map((item) => item.group))];
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('palette.title')} hideTitle>
      <Command label={t('palette.title')} loop>
        <Command.Input
          className={styles.input}
          placeholder={t('palette.placeholder')}
          {...(initialSearch !== undefined && { defaultValue: initialSearch })}
        />
        <NoMatch />
        <Command.List className={styles.list} label={t('palette.title')}>
          {groups.map((group) => (
            <Command.Group key={group} heading={group} className={styles.group}>
              {items
                .filter((item) => item.group === group)
                .map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`${item.label} ${item.id}`}
                    className={styles.item}
                    onSelect={() => {
                      onOpenChange(false);
                      item.run();
                    }}
                  >
                    {item.icon}
                    <span className={styles.label} lang={item.lang}>
                      {item.label}
                    </span>
                    {item.shortcut && <Kbd keys={item.shortcut} />}
                  </Command.Item>
                ))}
            </Command.Group>
          ))}
        </Command.List>
      </Command>
    </Dialog>
  );
}

/** Stands outside the list, because a listbox without options is an accessibility error. */
function NoMatch() {
  const t = useT();
  const none = useCommandState((state) => state.filtered.count === 0);
  return (
    <p role="status" className={none ? styles.empty : 'visually-hidden'}>
      {none && t('palette.empty')}
    </p>
  );
}
