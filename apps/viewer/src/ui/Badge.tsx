import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Badge.module.css';

export type Severity = 'critical' | 'serious' | 'minor';
export type Tone = Severity | 'good' | 'accent' | 'neutral';

/** Severity marks differ in shape as well as colour: triangle, diamond, circle, tick. */
export function SeverityMark({ tone }: { tone: Severity | 'good' }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      fill="currentColor"
      className={cx(styles.mark, styles[`mark-${tone}`])}
    >
      {tone === 'critical' && <path d="M8 1.5 15.2 14H.8z" />}
      {tone === 'serious' && <path d="M8 .8 15.2 8 8 15.2.8 8z" />}
      {tone === 'minor' && <circle cx="8" cy="8" r="5.5" />}
      {tone === 'good' && (
        <path
          d="m3 8.5 3.5 3.5L13 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const mark = tone === 'neutral' || tone === 'accent' ? null : <SeverityMark tone={tone} />;
  return (
    <span className={cx(styles.badge, tone !== 'neutral' && styles[tone])}>
      {mark}
      {children}
    </span>
  );
}
