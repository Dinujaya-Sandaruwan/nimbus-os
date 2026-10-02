import type { TableStyleOptions } from '../../shared/model/table';

/** The table options a style thumbnail is drawn under. */
export type ThumbnailOptions = Omit<TableStyleOptions, 'name'> & {
  headerRow: boolean;
  totalsRow: boolean;
};

/** Format as Table's thumbnails: a header row and banded rows, as a new table has. */
export const GALLERY_OPTIONS: Readonly<ThumbnailOptions> = Object.freeze({
  headerRow: true,
  totalsRow: false,
  bandedRows: true,
  bandedColumns: false,
  firstColumn: false,
  lastColumn: false,
});
