/**
 * Names shared by the command line and the viewer. This file imports nothing, so that the viewer
 * does not have to load the validation library.
 */

/**
 * Raise the first number when older readers would misread a file, the second for additions.
 * Readers refuse a first number that they do not know.
 */
export const SCHEMA_VERSION = '1.1';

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

/** Pixels, wide enough for the largest zoom level of the wall. */
export const THUMBNAIL_WIDTH = 320;

/** Height divided by width of the small pictures on the wall. */
export const thumbnailShape = ({ width, height }: { width: number; height: number }) =>
  height > width ? 4 / 3 : 3 / 4;
