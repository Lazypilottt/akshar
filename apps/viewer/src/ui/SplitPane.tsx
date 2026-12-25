import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { pixels } from '../design/tokens';
import styles from './SplitPane.module.css';

const MIN = 30;
const MAX = 80;
const clamp = (value: number) => Math.min(MAX, Math.max(MIN, value));

/** On a very wide window the text in the second pane stays readable, and the first gets the rest. */
const startingAt = (initial: number) =>
  clamp(Math.max(initial, 100 - (100 * pixels('--panel-width')) / innerWidth));

/** Two panes side by side with a handle that works by pointer and arrow keys. Stacks when narrow. */
export function SplitPane({
  label,
  start,
  end,
  initial = 65,
}: {
  /** Accessible name of the handle, for example "Resize the findings panel". */
  label: string;
  start: ReactNode;
  end: ReactNode;
  initial?: number;
}) {
  const [size, setSize] = useState(() => startingAt(initial));
  const frame = useRef<HTMLDivElement>(null);
  return (
    <div ref={frame} className={styles.split} style={{ '--split': `${size}%` } as CSSProperties}>
      <div className={styles.pane}>{start}</div>
      {/* A focusable separator is the ARIA pattern for a window splitter. */}
      {/* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
      <div
        role="separator"
        aria-label={label}
        aria-orientation="vertical"
        aria-valuenow={Math.round(size)}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        tabIndex={0}
        className={styles.handle}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={(event) => {
          const box = frame.current?.getBoundingClientRect();
          if (!box || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const share = ((event.clientX - box.left) / box.width) * 100;
          setSize(
            clamp(getComputedStyle(event.currentTarget).direction === 'rtl' ? 100 - share : share),
          );
        }}
        onKeyDown={(event) => {
          const step = { ArrowLeft: -5, ArrowRight: 5, Home: -100, End: 100 }[event.key];
          if (step === undefined) return;
          event.preventDefault();
          setSize((current) => clamp(current + step));
        }}
      />
      {/* eslint-enable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
      <div className={styles.pane} data-pane>
        {end}
      </div>
    </div>
  );
}
