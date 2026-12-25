import { ToggleGroup } from 'radix-ui';
import type { ReactNode } from 'react';
import styles from './Segmented.module.css';

export interface Segment {
  value: string;
  label: ReactNode;
}

/** A choice of one from a few. One tab stop; arrow keys move between the segments. */
export function Segmented({
  label,
  segments,
  value,
  onValueChange,
  dir = 'ltr',
}: {
  label: string;
  segments: Segment[];
  value: string;
  onValueChange: (value: string) => void;
  /** The direction in which the segments follow each other. */
  dir?: 'ltr' | 'rtl';
}) {
  return (
    <ToggleGroup.Root
      type="single"
      className={styles.group}
      dir={dir}
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        // Pressing the chosen segment again would leave nothing chosen.
        if (next) onValueChange(next);
      }}
    >
      {segments.map((segment) => (
        <ToggleGroup.Item key={segment.value} value={segment.value} className={styles.segment}>
          {segment.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
