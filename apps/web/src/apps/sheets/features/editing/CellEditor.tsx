import { useLayoutEffect, useMemo, useRef } from 'react';

import type { GridGeometry } from '../../shared/grid/contracts';
import { cellRange } from '../../shared/model/address';
import { mergeAt } from '../../shared/model/sheet';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import { sheetById } from '../../shared/model/workbook';
import { cssFont, fillColor, fontPx, textDecoration } from '../../shared/render/cellCss';
import { cssColor } from '../../shared/render/colors';
import { measureText } from '../../shared/render/measure';
import { textPad } from '../../shared/render/cellText';
import { updateEdit } from '../../shared/store/editing';
import { editorKeyDown, type OnProblem } from '../../shared/store/editKeys';
import type { EditState } from '../../shared/store/edit';
import { colouredRuns, formulaRefs } from '../../shared/store/formulaRefs';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import styles from './Editing.module.css';
import { FormulaTips } from './FormulaTips';

export interface CellEditorProps {
  geometry: GridGeometry;
  /** Called when Enter finds a formula Excel couldn't read. */
  onProblem?: OnProblem;
}

/**
 * The text box typed into over the cell being edited, in the cell's own
 * font and fill. It widens to the right as the text grows, then wraps and
 * grows down, as Excel's does. Only shown while the edited cell's sheet
 * is the one showing.
 */
export function CellEditor({ geometry, onProblem }: CellEditorProps) {
  const edit = useSheets((state) => state.edit);
  const activeSheet = useSheets((state) => state.activeSheet);
  if (edit?.sheetId !== activeSheet) return null;
  return <EditorBox edit={edit} geometry={geometry} onProblem={onProblem} />;
}

function EditorBox({ edit, geometry, onProblem }: CellEditorProps & { edit: EditState }) {
  const store = useSheetsStore();
  const workbook = useSheets((state) => state.engine.workbook);
  const box = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const sheet = sheetById(workbook, edit.sheetId);

  // While editing, ribbon commands hand the keyboard back to the editor, not the grid.
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const previous = store.getState().focus;
    store.getState().set({
      focus: () => {
        element.focus({ preventScroll: true });
        const current = store.getState().edit;
        if (current) element.setSelectionRange(current.selStart, current.selEnd);
      },
    });
    if (store.getState().edit?.where === 'cell') element.focus({ preventScroll: true });
    return () => {
      const owned = document.activeElement === element || document.activeElement === document.body;
      store.getState().set({ focus: previous });
      if (owned) previous();
    };
  }, [store]);

  // Puts the caret where the edit says, after a key that changed the text from outside.
  useLayoutEffect(() => {
    const element = box.current;
    if (!element || document.activeElement !== element) return;
    if (element.selectionStart !== edit.selStart || element.selectionEnd !== edit.selEnd)
      element.setSelectionRange(edit.selStart, edit.selEnd);
  }, [edit.selStart, edit.selEnd, edit.text]);

  const area = (sheet && mergeAt(sheet, edit.row, edit.col)) ?? cellRange(edit.row, edit.col);
  const rect = geometry.rect(area);
  const style = getStyle(workbook.styles, sheet ? styleIdAt(sheet, edit.row, edit.col) : 0);
  const { scale, cells } = geometry;
  const font = cssFont(style, scale);
  const pad = textPad(scale);
  const lineHeight = Math.ceil(fontPx(style.fontSize, scale) * 1.25);
  const lines = edit.text.split('\n');
  const widest = Math.max(...lines.map((line) => measureText(line, font)));
  const room = Math.max(rect.width, cells.left + cells.width - rect.left);
  const width = Math.min(room, Math.max(rect.width, Math.ceil(widest) + pad * 2 + 4));
  const height = Math.max(rect.height, lines.length * lineHeight + 2);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element?.scrollHeight) return;
    element.style.height = '0px';
    element.style.height = `${String(Math.max(height, element.scrollHeight))}px`;
    if (mirror.current) mirror.current.style.height = element.style.height;
  });

  const fill = fillColor(style.fill) ?? '#ffffff';
  const refs = useMemo(
    () => formulaRefs(edit.text, workbook, edit.sheetId),
    [edit.text, edit.sheetId, workbook],
  );
  const wrap = width >= room ? 'soft' : 'off';
  const box0 = {
    left: rect.left - cells.left,
    top: rect.top - cells.top,
    width,
    height,
    padding: `0 ${String(pad)}px`,
    // After `font`, which would otherwise reset it.
    font,
    lineHeight: `${String(lineHeight)}px`,
    textDecoration: textDecoration(style),
    textAlign: style.hAlign === 'right' || style.hAlign === 'center' ? style.hAlign : 'left',
  } as const;
  const color = cssColor(style.fontColor, '#000000');
  return (
    <>
      <div
        className={styles.clip}
        style={{ left: cells.left, top: cells.top, width: cells.width, height: cells.height }}
      >
        {refs.length > 0 && (
          <div
            ref={mirror}
            className={styles.mirror}
            data-wrap={wrap}
            aria-hidden
            style={{ ...box0, color, background: fill }}
          >
            {colouredRuns(edit.text, refs).map((run, index) => (
              <span key={index} style={run.color ? { color: run.color } : undefined}>
                {run.text}
              </span>
            ))}
            {'\u200b'}
          </div>
        )}
        <textarea
          ref={box}
          className={refs.length > 0 ? `${styles.editor} ${styles.coloured}` : styles.editor}
          aria-label={`Edit cell, ${sheet?.name ?? ''}`}
          data-cell-editor=""
          spellCheck={false}
          value={edit.text}
          wrap={wrap}
          style={{ ...box0, color, caretColor: color, background: fill }}
          onChange={(event) =>
            updateEdit(store, {
              text: event.target.value,
              selStart: event.target.selectionStart,
              selEnd: event.target.selectionEnd,
            })
          }
          onSelect={(event) => {
            const target = event.currentTarget;
            const current = store.getState().edit;
            // A key that changed the text fires this before React has drawn the new text.
            if (
              current?.text === target.value &&
              (current.selStart !== target.selectionStart || current.selEnd !== target.selectionEnd)
            )
              updateEdit(store, { selStart: target.selectionStart, selEnd: target.selectionEnd });
          }}
          onFocus={() => {
            if (store.getState().edit?.where !== 'cell') updateEdit(store, { where: 'cell' });
          }}
          onKeyDown={(event) => {
            // The grid under it moves the selection on arrows; the editor keeps its own.
            event.stopPropagation();
            if (editorKeyDown(store, event, onProblem)) event.preventDefault();
          }}
        />
      </div>
      <FormulaTips edit={edit} left={Math.max(cells.left, rect.left)} top={rect.top + height + 2} />
    </>
  );
}
