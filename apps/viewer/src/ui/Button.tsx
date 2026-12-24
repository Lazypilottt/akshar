import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cx } from './cx';
import { Tooltip } from './Tooltip';
import styles from './Button.module.css';

interface Look {
  variant?: 'primary' | 'secondary' | 'quiet';
  size?: 'md' | 'sm';
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ComponentPropsWithRef<'button'> & Look) {
  return (
    <button
      type={type}
      className={cx(styles.button, styles[variant], size === 'sm' && styles.sm, className)}
      {...props}
    />
  );
}

/** A button that shows only an icon. The label is its accessible name and its tooltip. */
export function IconButton({
  label,
  shortcut,
  variant = 'quiet',
  size = 'md',
  className,
  children,
  ...props
}: Omit<ComponentPropsWithRef<'button'>, 'aria-label'> &
  Look & { label: string; shortcut?: string; children: ReactNode }) {
  return (
    <Tooltip content={label} shortcut={shortcut}>
      <button
        type="button"
        aria-label={label}
        className={cx(
          styles.button,
          styles[variant],
          styles.icon,
          size === 'sm' && styles.sm,
          className,
        )}
        {...props}
      >
        {children}
      </button>
    </Tooltip>
  );
}
