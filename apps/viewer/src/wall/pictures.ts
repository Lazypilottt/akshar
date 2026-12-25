import {
  THUMBNAIL_GUTTER,
  THUMBNAIL_WIDTHS,
  WIDEST_IN_ROWS,
  type ThumbnailWidth,
} from '@akshar/capture/kinds';

/** One picture of the wall, as the report stores it. */
export interface Picture {
  /** The file of its row in the two small sizes, see stripName. */
  strip: string;
  /** Its place in that file. */
  column: number;
  columns: number;
  /** The screen, which names the file in the largest size. */
  screen: string;
}

/** The smallest size that is not blurred at a width in real pixels. */
export const widthFor = (pixels: number): ThumbnailWidth =>
  // A few pixels too few are invisible, and save loading the next size.
  THUMBNAIL_WIDTHS.find((width) => width * 1.1 >= pixels) ?? THUMBNAIL_WIDTHS.at(-1)!;

const inRow = (width: ThumbnailWidth) => width <= WIDEST_IN_ROWS;

export const pictureUrl = (base: string, picture: Picture, width: ThumbnailWidth) =>
  `${base}thumbs/${width}/${inRow(width) ? picture.strip : picture.screen}.webp`;

/** Sizes to show until the wanted one is there: the next smaller ones first. */
export const standIns = (width: ThumbnailWidth): ThumbnailWidth[] => {
  const at = THUMBNAIL_WIDTHS.indexOf(width);
  return [...THUMBNAIL_WIDTHS.slice(0, at).toReversed(), ...THUMBNAIL_WIDTHS.slice(at + 1)];
};

/** Where a picture stands in its file, in the pixels of the file. */
export function placeIn(picture: Picture, width: ThumbnailWidth) {
  if (!inRow(width)) return { left: 0, total: width as number };
  const step = width + 2 * THUMBNAIL_GUTTER;
  return { left: picture.column * step + THUMBNAIL_GUTTER, total: picture.columns * step };
}
