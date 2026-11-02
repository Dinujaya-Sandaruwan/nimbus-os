import { selectedRect } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';

import { PX_PER_PT } from '../../shared/model/units';

/** The rows of the table with the cursor, as drawn, leaving out page breaks. */
function drawnRows(view: EditorView): HTMLTableRowElement[] {
  const { tableStart } = selectedRect(view.state);
  const dom = view.nodeDOM(tableStart - 1);
  if (!(dom instanceof HTMLElement)) return [];
  const table = dom instanceof HTMLTableElement ? dom : dom.querySelector('table');
  if (!table) return [];
  return [...table.tBodies[0]?.rows ?? []].filter(
    (row) => !row.classList.contains('w-page-gap-row'),
  );
}

/** How tall a row is drawn, in points, zoom aside. */
export function rowHeight(view: EditorView, row: number): number {
  const drawn = drawnRows(view)[row];
  return drawn ? Math.round((drawn.offsetHeight / PX_PER_PT) * 100) / 100 : 0;
}

/** Each column's drawn width in pixels, zoom aside; empty when no row spans them all singly. */
export function drawnColumns(view: EditorView): number[] {
  const { map } = selectedRect(view.state);
  const row = drawnRows(view).find((candidate) => candidate.cells.length === map.width);
  return row ? [...row.cells].map((cell) => cell.offsetWidth) : [];
}
