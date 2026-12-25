import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './State.module.css';

interface StateProps {
  title: string;
  children?: ReactNode;
  /** A command to run or the technical message, shown in a monospaced block. */
  detail?: ReactNode;
  action?: ReactNode;
}

/** Says why there is nothing to show and what to do next. */
export function EmptyState({ title, children, detail, action }: StateProps) {
  return (
    <section className={styles.state}>
      <h2 className={styles.title}>{title}</h2>
      {children && <div className={styles.text}>{children}</div>}
      {detail && <code className={styles.detail}>{detail}</code>}
      {action}
    </section>
  );
}

/** Says what went wrong and how to fix it. Announced by screen readers at once. */
export function ErrorState({ title, children, detail, action }: StateProps) {
  return (
    <section className={cx(styles.state, styles.error)} role="alert">
      <h2 className={styles.title}>{title}</h2>
      {children && <div className={styles.text}>{children}</div>}
      {detail && <code className={styles.detail}>{detail}</code>}
      {action}
    </section>
  );
}
