import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from '../ui';
import styles from './Page.module.css';

/** The address of the last page, to tell a navigation from a page that finished loading. */
let lastPath: string | undefined;
/** True while a page that had the focus is replaced, for example a skeleton by its view. */
let focusLost = false;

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
  useLayoutEffect(() => {
    const element = heading.current;
    return () => {
      if (document.activeElement === element) focusLost = true;
    };
  }, []);
  useEffect(() => {
    document.title = `${title} · Akshar`;
    const [path] = location.hash.split('?');
    if (focusLost || (lastPath !== undefined && lastPath !== path)) {
      heading.current?.focus({ preventScroll: true });
    }
    focusLost = false;
    lastPath = path;
  }, [title]);
  return (
    <main id="main" data-fill={fill || undefined} className={cx(styles.page, fill && styles.fill)}>
      <h1 ref={heading} tabIndex={-1} className={hideTitle ? 'visually-hidden' : styles.title}>
        {title}
      </h1>
      {children}
    </main>
  );
}
