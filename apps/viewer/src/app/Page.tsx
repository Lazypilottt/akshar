import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '../ui';
import styles from './Page.module.css';

let firstPage = true;

/**
 * The frame of every view. After a navigation it moves focus to the heading, so keyboard and
 * screen-reader users start at the top of the new view. The first page load is left alone.
 */
export function Page({
  title,
  hideTitle = false,
  fill = false,
  children,
}: {
  title: string;
  hideTitle?: boolean;
  /** Uses the full height below the top bar, for views that scroll inside themselves. */
  fill?: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${title} · Akshar`;
    if (firstPage) firstPage = false;
    else heading.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <main id="main" className={cx(styles.page, fill && styles.fill)}>
      <h1 ref={heading} tabIndex={-1} className={hideTitle ? 'visually-hidden' : styles.title}>
        {title}
      </h1>
      {children}
    </main>
  );
}
