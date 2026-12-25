import { SeverityMark } from '../ui';
import { useT } from '../i18n';
import { useReport } from './context';
import styles from './Notices.module.css';

/** What a reader must know before trusting the report: screens that are missing, or none wrong. */
export function Notices() {
  const t = useT();
  const { screens, findings } = useReport();
  const failed = screens.filter((screen) => screen.status === 'failed').length;
  const checked = screens.length - failed;
  return (
    <>
      {failed > 0 && (
        <p className={styles.warning}>
          <SeverityMark tone="serious" />
          {t('summary.failed', { n: failed })}
        </p>
      )}
      {findings.length === 0 && checked > 0 && (
        <p className={styles.good}>
          <SeverityMark tone="good" />
          {t('summary.cleanText', { n: checked })}
        </p>
      )}
    </>
  );
}
