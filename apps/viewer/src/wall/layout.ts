/**
 * Where everything stands on the wall, in CSS pixels. Pictures grow with the zoom, while names and
 * gaps keep their size, so that they stay readable. The canvas and the grid of links share this.
 */

/** Sizes that do not change with the zoom. They come from the design tokens. */
export interface Metrics {
  /** Around the whole wall. */
  padding: number;
  /** Height of the row with the languages. */
  head: number;
  gapX: number;
  gapY: number;
}

export interface WallLayout extends Metrics {
  columns: number;
  rows: number;
  /** Height divided by width of a picture. */
  shape: number;
  /** Height of the name above each row. */
  captions: readonly number[];
  /** Where each row would start if pictures had no height. One more entry than rows. */
  starts: readonly number[];
}

/** What the reader sees: the left and top edge, the size of the window, and a picture's width. */
export interface View {
  x: number;
  y: number;
  width: number;
  height: number;
  thumb: number;
}

export function createLayout(
  metrics: Metrics,
  { columns, shape, captions }: Pick<WallLayout, 'columns' | 'shape' | 'captions'>,
): WallLayout {
  const starts = [metrics.head];
  for (const caption of captions) starts.push(starts.at(-1)! + caption + metrics.gapY);
  return { ...metrics, columns, shape, captions, starts, rows: captions.length };
}

export const columnLeft = (layout: WallLayout, column: number, thumb: number) =>
  layout.padding + column * (thumb + layout.gapX);
export const rowTop = (layout: WallLayout, row: number, thumb: number) =>
  layout.starts[row]! + row * thumb * layout.shape;
export const pictureTop = (layout: WallLayout, row: number, thumb: number) =>
  rowTop(layout, row, thumb) + layout.captions[row]!;

export const contentWidth = (layout: WallLayout, thumb: number) =>
  columnLeft(layout, layout.columns, thumb) - layout.gapX + layout.padding;
export const contentHeight = (layout: WallLayout, thumb: number) =>
  rowTop(layout, layout.rows, thumb) + layout.padding;

/** The width of a picture at which all languages fill the given width. */
export const fittingThumb = (
  { padding, gapX }: Pick<Metrics, 'padding' | 'gapX'>,
  columns: number,
  width: number,
) => (width - 2 * padding - (columns - 1) * gapX) / columns;

/** The last row that starts at or above a height. */
export function rowAt(layout: WallLayout, thumb: number, y: number): number {
  let [low, high] = [0, layout.rows - 1];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (rowTop(layout, middle, thumb) <= y) low = middle;
    else high = middle - 1;
  }
  return Math.max(0, low);
}

/** The rows that a reader sees, and a few more on both sides. */
export function visibleRows(layout: WallLayout, view: View, extra = 0) {
  return {
    first: Math.max(0, rowAt(layout, view.thumb, view.y) - extra),
    last: Math.min(layout.rows - 1, rowAt(layout, view.thumb, view.y + view.height) + extra),
  };
}

/** Keeps a view inside the wall. */
export function clampView(layout: WallLayout, view: View): View {
  const clamp = (value: number, content: number, room: number) =>
    Math.min(Math.max(0, value), Math.max(0, content - room));
  return {
    ...view,
    x: clamp(view.x, contentWidth(layout, view.thumb), view.width),
    y: clamp(view.y, contentHeight(layout, view.thumb), view.height),
  };
}

/**
 * Changes the size of the pictures and keeps the place under a point, such as the pointer, where
 * it is. The point is measured from the corner of the window.
 */
export function zoomAt(
  layout: WallLayout,
  view: View,
  thumb: number,
  point: { x: number; y: number },
): View {
  const across = view.x + point.x;
  const column = Math.min(
    layout.columns - 1,
    Math.max(0, Math.floor((across - layout.padding) / (view.thumb + layout.gapX))),
  );
  const part = Math.min(1, (across - columnLeft(layout, column, view.thumb)) / view.thumb);
  const rest = across - columnLeft(layout, column, view.thumb) - part * view.thumb;
  const down = view.y + point.y;
  const row = rowAt(layout, view.thumb, down);
  const height = view.thumb * layout.shape;
  // Inside a picture the same part of it stays, above and below it the same distance.
  const below = down - pictureTop(layout, row, view.thumb);
  const inside = Math.min(1, Math.max(0, below / height));
  const next = {
    x: columnLeft(layout, column, thumb) + part * thumb + rest - point.x,
    y:
      pictureTop(layout, row, thumb) +
      inside * thumb * layout.shape +
      (below - inside * height) -
      point.y,
  };
  return clampView(layout, { ...view, ...next, thumb });
}

/** Moves a view as little as possible, so that a whole cell and the name above it are visible. */
export function reveal(layout: WallLayout, view: View, row: number, column: number): View {
  const { thumb } = view;
  const nearest = (at: number, from: number, to: number, room: number) =>
    to - from > room || from < at ? from : Math.max(at, to - room);
  const left = columnLeft(layout, column, thumb);
  const top = rowTop(layout, row, thumb);
  const bottom = pictureTop(layout, row, thumb) + thumb * layout.shape + layout.gapY;
  return clampView(layout, {
    ...view,
    x: nearest(view.x, left - layout.padding, left + thumb + layout.padding, view.width),
    // The row with the languages covers the top of the window.
    y: nearest(view.y, top - layout.head, bottom, view.height),
  });
}

/** How many lines a name needs, breaking between words as a browser does. */
export function linesOf(name: string, room: number, measure: (text: string) => number): number {
  let lines = 1;
  let line = '';
  for (const word of name.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (measure(longer) <= room) {
      line = longer;
      continue;
    }
    if (line) lines++;
    // A word that is wider than the line goes on in the next ones.
    lines += Math.ceil(measure(word) / room) - 1;
    line = word;
  }
  return lines;
}
