import type { Rect, Screen } from './model';
import { useReportSource } from './context';
import styles from './CloseUp.module.css';

/** Pixels of the page around a place. */
const MARGIN = 20;
const sizeOf = (area: Rect) => ({
  width: Math.max(160, area.width + 2 * MARGIN),
  height: Math.max(72, area.height + 2 * MARGIN),
});

/** Keeps the room for a close-up, about as large as the one of the same text next to it. */
export function CloseUpSkeleton({ area }: { area: Rect }) {
  const { width, height } = sizeOf(area);
  return (
    <span
      aria-hidden="true"
      className={styles.closeUp}
      style={{ aspectRatio: `${width} / ${height}` }}
    />
  );
}

/** Enlarges the part of a screenshot around one place, and marks the place itself. */
export function CloseUp({
  screen,
  area,
  label,
  tone,
}: {
  screen: Screen;
  area: Rect;
  label: string;
  tone?: 'critical' | 'serious' | 'minor' | undefined;
}) {
  const { base } = useReportSource();
  const size = sizeOf(area);
  const width = Math.min(screen.width, size.width);
  const height = Math.min(screen.height, size.height);
  const clamp = (value: number, max: number) => Math.min(Math.max(0, value), Math.max(0, max));
  const x = clamp(area.x + area.width / 2 - width / 2, screen.width - width);
  const y = clamp(area.y + area.height / 2 - height / 2, screen.height - height);
  return (
    <svg
      role="img"
      aria-label={label}
      className={styles.closeUp}
      viewBox={`${x} ${y} ${width} ${height}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <image
        href={`${base}${screen.screenshot}`}
        width={screen.width}
        height={screen.height}
        preserveAspectRatio="none"
      />
      {tone && (
        <rect
          x={area.x - 2}
          y={area.y - 2}
          width={area.width + 4}
          height={area.height + 4}
          rx={2}
          className={styles[tone]}
        />
      )}
    </svg>
  );
}
