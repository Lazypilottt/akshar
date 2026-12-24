import styles from './Skeleton.module.css';

/** Holds the place of content that is loading. Sizes are CSS lengths or tokens. */
export function Skeleton({ width = '100%', height }: { width?: string; height: string }) {
  return <span className={styles.skeleton} style={{ width, height }} aria-hidden="true" />;
}
