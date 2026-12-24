import type { ComponentPropsWithRef, ReactNode } from 'react';
import styles from './Chip.module.css';

/** A filter that is on or off, with an optional count of what it would show. */
export function Chip({
  selected,
  count,
  icon,
  children,
  ...props
}: Omit<ComponentPropsWithRef<'button'>, 'aria-pressed'> & {
  selected: boolean;
  count?: number;
  icon?: ReactNode;
}) {
  return (
    <button type="button" className={styles.chip} aria-pressed={selected} {...props}>
      {icon}
      <span>{children}</span>
      {count !== undefined && <span className={styles.count}>{count}</span>}
    </button>
  );
}
