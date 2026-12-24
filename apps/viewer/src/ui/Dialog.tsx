import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { useT } from '../i18n';
import { IconButton } from './Button';
import { cx } from './cx';
import styles from './Dialog.module.css';

export function Dialog({
  open,
  onOpenChange,
  title,
  hideTitle = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Keeps the title for screen readers only, for dialogs that start with an input. */
  hideTitle?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className={styles.scrim} />
        <Radix.Content
          className={cx(styles.dialog, hideTitle && styles.top)}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            if (hideTitle) return; // The input takes focus itself.
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
        >
          {hideTitle ? (
            <Radix.Title className="visually-hidden">{title}</Radix.Title>
          ) : (
            <header className={styles.header}>
              <Radix.Title className={styles.title}>{title}</Radix.Title>
              <Radix.Close asChild>
                <IconButton label={t('close')}>
                  <X />
                </IconButton>
              </Radix.Close>
            </header>
          )}
          {hideTitle ? children : <div className={styles.body}>{children}</div>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
