import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import { useRef, type ReactNode } from 'react';
import { useT } from '../i18n';
import { IconButton } from './Button';
import { cx } from './cx';
import styles from './Dialog.module.css';

export function Dialog({
  open,
  onOpenChange,
  title,
  hideTitle = false,
  wide = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Keeps the title for screen readers only, for dialogs that start with an input. */
  hideTitle?: boolean;
  /** For dialogs with a picture and its explanation side by side. */
  wide?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const opener = useRef<Element | null>(null);
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className={styles.scrim} />
        <Radix.Content
          className={cx(styles.dialog, hideTitle && styles.top, wide && styles.wide)}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            opener.current = document.activeElement;
            if (hideTitle) return; // The input takes focus itself.
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          onCloseAutoFocus={(event) => {
            // Radix gives the focus back only to a trigger of its own. When the dialog led to
            // another view, that view has taken the focus already.
            event.preventDefault();
            const isLost = document.activeElement === document.body;
            if (isLost && opener.current instanceof HTMLElement) opener.current.focus();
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
