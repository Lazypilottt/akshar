import { MoveHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useT } from '../i18n';
import { useReportSource } from '../report/context';
import type { Rect, Screen } from '../report/model';
import { cx, type Severity } from '../ui';
import { showInPane } from '../inspector/Shot';
import styles from './Slider.module.css';

export interface Side {
  screen: Screen;
  /** Folder of the run in the report, ending in a slash. */
  folder: string;
  /** Says what the picture shows. */
  label: string;
  marks: { area: Rect; severity: Severity }[];
}

/** Pixels between a marked place and the line at the start. */
const GAP = 12;

/** The line starts beside the marked place, so that the picture that has the finding shows it. */
function startOf(before: Side | undefined, after: Side | undefined): number {
  if (!before) return 0;
  if (!after) return 100;
  const { width } = after.screen;
  const [mark] = after.marks;
  if (mark) return Math.max(0, ((mark.area.x - GAP) / width) * 100);
  const [gone] = before.marks;
  if (gone) return Math.min(100, ((gone.area.x + gone.area.width + GAP) / width) * 100);
  return 50;
}

/** Two pictures of one screen on top of each other, and a line that moves between them. */
export function Slider({ before, after }: { before: Side | undefined; after: Side | undefined }) {
  const t = useT();
  const [at, setAt] = useState(() => Math.round(startOf(before, after)));
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mark = frame.current?.querySelector('[data-mark]');
    if (mark) showInPane(mark, true);
  }, []);
  const sides = [before, after].filter((side) => side !== undefined);
  const [first] = sides;
  if (!first) return null;
  const width = (after ?? first).screen.width;
  const height = Math.max(...sides.map(({ screen }) => screen.height));
  const both = before !== undefined && after !== undefined;
  return (
    <div className={styles.slider} style={{ width, '--at': `${at}%` } as CSSProperties}>
      {both && (
        <p className={styles.labels}>
          <span className={cx(at < 1 && styles.hidden)}>{t('compare.before')}</span>
          <span className={cx(at > 99 && styles.hidden)}>{t('compare.after')}</span>
        </p>
      )}
      <div ref={frame} className={styles.frame} style={{ aspectRatio: `${width} / ${height}` }}>
        {before && <Picture side={before} width={width} height={height} />}
        {after && (
          <Picture side={after} width={width} height={height} className={both && styles.after} />
        )}
        {both && (
          <>
            <input
              type="range"
              min={0}
              max={100}
              value={at}
              className={styles.range}
              aria-label={t('compare.slider')}
              aria-valuetext={t('compare.sliderValue', { percent: at })}
              onChange={(event) => setAt(Number(event.currentTarget.value))}
            />
            <span aria-hidden="true" className={styles.line}>
              <span className={styles.knob}>
                <MoveHorizontal />
              </span>
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function Picture({
  side: { screen, folder, label, marks },
  width,
  height,
  className,
}: {
  side: Side;
  width: number;
  height: number;
  className?: string | false | undefined;
}) {
  const { base } = useReportSource();
  const percent = (value: number, whole: number) => `${(value / whole) * 100}%`;
  return (
    <div className={cx(styles.picture, className)}>
      <img
        src={`${base}${folder}${screen.screenshot}`}
        width={screen.width}
        height={screen.height}
        alt={label}
        decoding="sync"
        style={{ width: percent(screen.width, width) }}
      />
      {marks.map(({ area, severity }, index) => (
        <span
          key={index}
          data-mark
          className={cx(styles.mark, styles[severity])}
          style={{
            left: percent(area.x, width),
            top: percent(area.y, height),
            width: percent(area.width, width),
            height: percent(area.height, height),
          }}
        />
      ))}
    </div>
  );
}
