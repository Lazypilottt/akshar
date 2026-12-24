import { Toolbar as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import styles from './Toolbar.module.css';

/** Groups buttons into one tab stop; arrow keys move between them. */
export function Toolbar({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Radix.Root className={styles.toolbar} aria-label={label}>
      {children}
    </Radix.Root>
  );
}

export const ToolbarItem = ({ children }: { children: ReactNode }) => (
  <Radix.Button asChild>{children}</Radix.Button>
);

export const ToolbarSeparator = () => <Radix.Separator className={styles.separator} />;
