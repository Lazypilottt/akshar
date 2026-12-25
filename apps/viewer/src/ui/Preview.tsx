import { HoverCard } from 'radix-ui';
import type { ReactNode } from 'react';
import styles from './Popover.module.css';

/** Shows more about a link while the pointer rests on it or it has keyboard focus. */
export function Preview({
  trigger,
  children,
  defaultOpen,
}: {
  trigger: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <HoverCard.Root openDelay={350} closeDelay={80} defaultOpen={defaultOpen}>
      <HoverCard.Trigger asChild>{trigger}</HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          className={styles.popover}
          side="right"
          align="start"
          sideOffset={8}
          collisionPadding={12}
        >
          {children}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}
