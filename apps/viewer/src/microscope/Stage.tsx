import type { Shaping } from '@akshar/capture/schema';
import { cx } from '../ui';
import type { Arrangement } from './layout';
import styles from './Stage.module.css';

/** In thousandths of the font size, like everything in the drawing. */
const TILE = 60;
const LABEL = 160;

/** The shapes of a syllable at one step. Moving to another step lets them glide there. */
export function Stage({
  arrangement: { shapes, box },
  file,
  step,
  label,
  joinerOf,
}: {
  arrangement: Arrangement;
  file: Shaping;
  step: number;
  label: string;
  /** The name of an invisible joiner. */
  joinerOf: (character: number) => string;
}) {
  const isDone = step === (shapes[0]?.places.length ?? 0) - 1;
  return (
    <svg
      role="img"
      aria-label={label}
      className={styles.stage}
      viewBox={[box.x, box.y, box.width, box.height].join(' ')}
    >
      <line className={styles.baseline} x1={box.x} x2={box.x + box.width} y1={0} y2={0} />
      {shapes.map(({ key, shape, of, ink, places }) => {
        const { x, y, visible, changed } = places[step]!;
        const outline = shape === undefined ? undefined : file.shapes[shape]!;
        const scale = outline ? 1000 / file.fonts[outline.font]!.unitsPerEm : 1;
        return (
          <g
            key={key}
            className={cx(styles.shape, !visible && styles.hidden, changed && styles.changed)}
            style={{ transform: `translate(${x}px, ${y}px)` }}
          >
            <rect
              className={cx(styles.tile, isDone && styles.hidden)}
              x={ink.left - TILE}
              width={ink.right - ink.left + 2 * TILE}
              y={box.y + TILE}
              height={box.height - 2 * TILE}
              rx={TILE / 2}
            />
            {outline ? (
              <path d={outline.path} transform={`scale(${scale} ${-scale})`} />
            ) : (
              <text
                x={(ink.left + ink.right) / 2}
                y={-300}
                fontSize={LABEL}
                className={styles.joiner}
              >
                {of.map(joinerOf).join(' ')}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
