import { ChevronRight } from 'lucide-react';
import { useT } from '../i18n';
import type { CodeFinding } from '../report/model';
import { languageName } from '../report/names';
import { sayFinding } from '../report/say';
import { Badge, CopyField } from '../ui';
import styles from './InCode.module.css';

/** Findings of the source code that no captured screen shows, so there is no picture of them. */
export function InCode({ findings, isOpen }: { findings: CodeFinding[]; isOpen: boolean }) {
  const t = useT();
  return (
    <details className={styles.box} open={isOpen}>
      <summary className={styles.summary}>
        <ChevronRight aria-hidden="true" className={styles.arrow} />
        <span>
          <strong>{t('code.more', { n: findings.length })}</strong>{' '}
          {t('code.hint', { n: findings.length })}
        </span>
      </summary>
      <ul className={styles.list}>
        {findings.map((finding) => (
          <Item key={finding.id} finding={finding} />
        ))}
      </ul>
    </details>
  );
}

function Item({ finding }: { finding: CodeFinding }) {
  const t = useT();
  const { title, cause, fix } = sayFinding(t, finding.message);
  const { file, line, url } = finding.code;
  return (
    <li className={styles.item}>
      <p className={styles.labels}>
        <Badge tone={finding.severity}>{t(`severity.${finding.severity}`)}</Badge>
        <span>
          {t(`kind.${finding.class}`)}
          {finding.language !== undefined && `, ${languageName(t, finding.language)}`}
        </span>
      </p>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.cause}>{cause}</p>
      <p className={styles.fix}>{fix}</p>
      <CopyField
        text={`${file}:${line}`}
        href={url}
        label={t('code.copy')}
        copied={t('code.copied')}
      />
    </li>
  );
}
