import type { GridGeometry } from '../../shared/grid/contracts';
import { cellRange } from '../../shared/model/address';
import type { Note } from '../../shared/model/note';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import styles from './Notes.module.css';
import { finishNote, notesLocked, notesView, useNotesView } from './notes';

/** A note's size, and how far right of and above its cell it sits, in pixels at 100%. */
const WIDTH = 144;
const HEIGHT = 80;
const GAP = 14;
const RISE = 8;

/**
 * The notes showing beside their cells, each joined to its cell's corner
 * by a line: those shown one by one or with Show All Notes, the one under
 * the pointer, and the one being typed in. Hidden while their cell is
 * scrolled out of sight or in a hidden row or column.
 */
export function NoteLayer({ geometry }: { geometry: GridGeometry }) {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  useSheets((state) => state.revision);
  const { hover, editing, showAll } = useNotesView(store, (view) => view);
  const here = (place: { sheetId: number; row: number; col: number } | null, note: Note) =>
    place?.sheetId === sheet.id && place.row === note.row && place.col === note.col;
  const { cells, scale } = geometry;

  const shown = (sheet.notes ?? []).filter((note) => {
    if (sheet.hiddenRows.has(note.row) || sheet.hiddenCols.has(note.col)) return false;
    if (!(note.visible || showAll || here(hover, note) || here(editing, note))) return false;
    const cell = geometry.rect(cellRange(note.row, note.col));
    return (
      cell.left < cells.left + cells.width &&
      cell.top < cells.top + cells.height &&
      cell.left + cell.width > cells.left &&
      cell.top + cell.height > cells.top
    );
  });

  return (
    <>
      {shown.map((note) => {
        const key = `${String(note.row)},${String(note.col)}`;
        const cell = geometry.rect(cellRange(note.row, note.col));
        const corner = { x: cell.left + cell.width, y: cell.top };
        const left = corner.x + GAP * scale;
        const top = Math.max(cells.top, corner.y - RISE * scale);
        const end = { x: left, y: top + RISE * scale };
        const typing = here(editing, note);
        const pinned = note.visible || showAll;
        return (
          <div key={key}>
            <svg
              className={styles.connector}
              style={{ left: corner.x, top: Math.min(corner.y, end.y), width: 1, height: 1 }}
            >
              <line
                x1={0}
                y1={corner.y - Math.min(corner.y, end.y)}
                x2={end.x - corner.x}
                y2={end.y - Math.min(corner.y, end.y)}
                stroke="#000"
                strokeWidth={1}
              />
            </svg>
            <div
              className={`${styles.note} ${!pinned && !typing ? styles.hovered : ''}`}
              data-note={key}
              role="note"
              aria-label={`Note by ${note.author}`}
              style={{
                left,
                top,
                width: WIDTH * scale,
                height: HEIGHT * scale,
                fontSize: 11 * scale,
              }}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => {
                if (!typing && !notesLocked(store.getState()))
                  notesView(store).setState({
                    editing: { sheetId: sheet.id, row: note.row, col: note.col },
                  });
              }}
            >
              <div className={styles.author}>{note.author}:</div>
              {typing ? (
                <textarea
                  className={styles.editor}
                  defaultValue={note.text}
                  aria-label="Note text"
                  spellCheck={false}
                  autoFocus
                  onFocus={(event) => {
                    const end = event.target.value.length;
                    event.target.setSelectionRange(end, end);
                  }}
                  onBlur={(event) => finishNote(store, event.target.value)}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === 'Escape') {
                      finishNote(store, event.currentTarget.value);
                      store.getState().focus();
                    }
                  }}
                />
              ) : (
                <div className={styles.text}>{note.text}</div>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
