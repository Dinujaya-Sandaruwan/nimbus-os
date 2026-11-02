import type { DrawingAnchor } from './anchor';

/** A picture floating over a sheet's cells, as Insert > Pictures puts one there. */
export interface SheetPicture {
  /** Unique among the sheet's floating objects, charts too; see `nextPictureId`. */
  id: number;
  name: string;
  /** Alternative text, kept from the file it came in. */
  description?: string;
  anchor: DrawingAnchor;
  mime: string;
  data: Uint8Array;
}

/**
 * Pictures number from here so a picture is never mistaken for a chart when
 * one is picked, and the two never share an id in a drawing part.
 */
const FIRST_PICTURE_ID = 1_000_000;

export function nextPictureId(pictures: readonly SheetPicture[] | undefined): number {
  return Math.max(FIRST_PICTURE_ID - 1, ...(pictures ?? []).map((picture) => picture.id)) + 1;
}
