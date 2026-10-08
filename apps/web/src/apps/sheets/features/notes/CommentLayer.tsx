import { useEffect } from 'react';

import type { GridGeometry } from '../../shared/grid/contracts';
import { cellRange } from '../../shared/model/address';
import { commentAt } from '../../shared/model/comment';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import styles from './Comments.module.css';
import { closeComment, samePlace, useCommentsView } from './comments';
import { CommentThreadView } from './CommentThreadView';

/** How far right of its cell a card sits, in pixels. */
const GAP = 8;
const WIDTH = 272;

/**
 * The comment card beside its cell: the thread open for typing in, or
 * else the one under the pointer, shown but not touched. The open card
 * closes once another cell is picked.
 */
export function CommentLayer({ geometry }: { geometry: GridGeometry }) {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  const active = useSheets((state) => state.selection.active);
  useSheets((state) => state.revision);
  const { hover, open } = useCommentsView(store, (view) => view);

  const stale =
    !!open && (open.sheetId !== sheet.id || open.row !== active.row || open.col !== active.col);
  useEffect(() => {
    if (stale) closeComment(store);
  }, [stale, store]);

  const place = open && !stale ? open : hover;
  if (place?.sheetId !== sheet.id) return null;
  if (sheet.hiddenRows.has(place.row) || sheet.hiddenCols.has(place.col)) return null;
  const typing = samePlace(place, open) && !stale;
  const thread = commentAt(sheet.comments, place.row, place.col);
  if (!thread && !typing) return null;

  const { cells } = geometry;
  const cell = geometry.rect(cellRange(place.row, place.col));
  const inView =
    cell.left < cells.left + cells.width &&
    cell.top < cells.top + cells.height &&
    cell.left + cell.width > cells.left &&
    cell.top + cell.height > cells.top;
  if (!inView) return null;
  const right = cell.left + cell.width + GAP;
  const left =
    right + WIDTH > cells.left + cells.width
      ? Math.max(cells.left, cell.left - GAP - WIDTH)
      : right;
  const top = Math.max(cells.top, cell.top);

  return (
    <div
      className={`${styles.card} ${typing ? '' : styles.hovered}`}
      role="dialog"
      aria-label={thread ? 'Comment thread' : 'New comment'}
      data-comment-card={`${String(place.row)},${String(place.col)}`}
      style={{ left, top }}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          closeComment(store);
          store.getState().focus();
        }
      }}
    >
      <CommentThreadView
        key={`${String(place.row)},${String(place.col)}`}
        place={place}
        thread={thread}
        interactive={typing}
        autoFocus={typing}
        onCancel={() => {
          closeComment(store);
          store.getState().focus();
        }}
      />
    </div>
  );
}
