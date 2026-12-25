/**
 * Names shared by the command line and the viewer. This file imports nothing, so that the viewer
 * does not have to load the validation library.
 */

/**
 * Raise the first number when older readers would misread a file, the second for additions.
 * Readers refuse a first number that they do not know.
 */
export const SCHEMA_VERSION = '1.2';

/** The ten kinds of bugs, in the order of the numbers used in lists of planted bugs. */
export const FAILURE_CLASSES = [
  'overflow',
  'clipping',
  'shaping',
  'missing-glyphs',
  'cut-syllable',
  'broken-syllable',
  'untranslated',
  'format',
  'concatenated',
  'length-risk',
] as const;
export type FailureClass = (typeof FAILURE_CLASSES)[number];

/** Worst first. */
export const SEVERITIES = ['critical', 'serious', 'minor'] as const;
export type Severity = (typeof SEVERITIES)[number];

/**
 * The widths of the pictures on the wall, in pixels. Each is at most twice the one before, so a
 * picture is never made much smaller on the screen, which would make it flicker while it moves.
 */
export const THUMBNAIL_WIDTHS = [48, 96, 192, 320, 640] as const;
export type ThumbnailWidth = (typeof THUMBNAIL_WIDTHS)[number];
/**
 * Up to this width a file holds a whole row of the wall: one screen in every language, the source
 * language first.
 */
export const WIDEST_IN_ROWS = 192;
/** Repeats the edge of each picture in such a file, so that its neighbour never shows. */
export const THUMBNAIL_GUTTER = 2;

/** The file of one row, without its folder: a screen in one variant. */
export const stripName = (screen: {
  route: string;
  viewport: string;
  engine: string;
  fonts: string;
}) => [screen.route, screen.viewport, screen.engine, screen.fonts].join('--');

/** Height divided by width of the small pictures on the wall. */
export const thumbnailShape = ({ width, height }: { width: number; height: number }) =>
  height > width ? 4 / 3 : 3 / 4;
