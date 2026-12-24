import { Popover as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import styles from './Popover.module.css';

export function Popover({
  trigger,
  label,
  children,
  defaultOpen,
  align = 'start',
}: {
  trigger: ReactNode;
  label: string;
  children: ReactNode;
  defaultOpen?: boolean;
  align?: 'start' | 'center' | 'end';
}) {
  return (
    <Radix.Root defaultOpen={defaultOpen}>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          className={styles.popover}
          aria-label={label}
          align={align}
          sideOffset={6}
          collisionPadding={12}
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
