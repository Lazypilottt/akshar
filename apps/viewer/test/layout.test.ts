import { expect, test } from 'vitest';
import {
  clampView,
  columnLeft,
  contentHeight,
  contentWidth,
  createLayout,
  fittingThumb,
  linesOf,
  pictureTop,
  reveal,
  rowAt,
  rowTop,
  visibleRows,
  zoomAt,
  type View,
} from '../src/wall/layout';

const metrics = { padding: 16, head: 60, gapX: 12, gapY: 20 };
const layout = createLayout(metrics, {
  ...{ columns: 5, shape: 4 / 3 },
  // The second name needs two lines.
  captions: Array.from({ length: 100 }, (_, row) => (row === 1 ? 60 : 40)),
});
const view: View = { x: 0, y: 0, width: 800, height: 600, thumb: 90 };

test('names keep their height and pictures grow', () => {
  expect([0, 1, 2].map((row) => rowTop(layout, row, 90))).toEqual([60, 240, 440]);
  expect([0, 1, 2].map((row) => rowTop(layout, row, 180))).toEqual([60, 360, 680]);
  expect(pictureTop(layout, 1, 90)).toBe(300);
  expect(contentWidth(layout, 90)).toBe(16 + 5 * 90 + 4 * 12 + 16);
  expect(contentHeight(layout, 90)).toBe(rowTop(layout, 99, 90) + 40 + 120 + 20 + 16);
  expect(contentWidth(layout, fittingThumb(metrics, 5, 800))).toBeCloseTo(800);
});

test('finds the rows in a window', () => {
  expect([0, 239, 240, 439, 440, 1e6].map((y) => rowAt(layout, 90, y))).toEqual([
    0, 0, 1, 1, 2, 99,
  ]);
  expect(visibleRows(layout, view)).toEqual({ first: 0, last: 2 });
  expect(visibleRows(layout, { ...view, y: 5000 }, 1)).toEqual({ first: 26, last: 31 });
});

test('zooming keeps the place under the pointer', () => {
  const from = { ...view, x: 0, y: 2950 };
  const point = { x: 250, y: 310 };
  /** The cell under the point, and where in its picture the point is. */
  const under = ({ x, y, thumb }: View) => {
    const row = rowAt(layout, thumb, y + point.y);
    const column = Math.floor((x + point.x - 16) / (thumb + 12));
    return [
      row,
      column,
      (x + point.x - columnLeft(layout, column, thumb)) / thumb,
      (y + point.y - pictureTop(layout, row, thumb)) / (thumb * layout.shape),
    ];
  };
  const before = under(from);
  expect(before[3]).toBeCloseTo(0.67);
  for (const thumb of [200, 240, 320]) {
    under(zoomAt(layout, from, thumb, point)).forEach((value, index) =>
      expect(value).toBeCloseTo(before[index]!),
    );
  }
  // There and back again.
  expect(zoomAt(layout, zoomAt(layout, from, 280, point), 90, point).y).toBeCloseTo(from.y);
  // Over a name, the distance to the picture stays.
  const name = { x: 100, y: 20 };
  const onName = { ...view, y: rowTop(layout, 30, 90) - 10 };
  const zoomed = zoomAt(layout, onName, 180, name);
  expect(zoomed.y + name.y - rowTop(layout, 30, 180)).toBeCloseTo(10);
});

test('a view stays on the wall', () => {
  expect(clampView(layout, { ...view, x: 900, y: -5 })).toMatchObject({ x: 0, y: 0 });
  expect(clampView(layout, { ...view, y: 1e6 }).y).toBe(contentHeight(layout, 90) - 600);
  expect(zoomAt(layout, { ...view, y: 1000 }, 56, { x: 0, y: 0 }).x).toBe(0);
});

test('shows a cell with its name, below the languages', () => {
  // Already visible.
  expect(reveal(layout, view, 1, 2)).toEqual(view);
  const down = reveal(layout, view, 10, 0);
  expect(down.y + 600).toBe(pictureTop(layout, 10, 90) + 120 + 20);
  const up = reveal(layout, { ...view, y: 3000 }, 10, 0);
  expect(up.y).toBe(rowTop(layout, 10, 90) - 60);
  const right = reveal(layout, { ...view, thumb: 300 }, 0, 4);
  expect(right.x).toBe(contentWidth(layout, 300) - 800);
});

test('counts the lines of a name', () => {
  const measure = (text: string) => text.length * 10;
  expect(linesOf('Cart', 100, measure)).toBe(1);
  expect(linesOf('Order placed today', 130, measure)).toBe(2);
  expect(linesOf('a settings_notifications_email', 100, measure)).toBe(4);
});
