import styles from './InspectorSkeleton.module.css';

/** The inspector before its data is there: two pictures and a panel in the same places. */
export function InspectorSkeleton() {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      <span className={styles.bar} />
      <span className={styles.picture} />
      <span className={styles.picture} />
      <span className={styles.panel} />
    </div>
  );
}
