import { useMemo, useRef, type HTMLAttributes } from 'react';

import { autoSumKeyDown } from '../features/autosum/autoSum';
import { cellsKeyDown } from '../features/cells/cells';
import { clipboardKeyDown, useClipboardEvents } from '../features/clipboard/clipboardGrid';
import { cfDecorator } from '../features/conditionalFormatting';
import { tableDecorator } from '../features/tables';
import { flashFillKeyDown } from '../features/datatools';
import { TraceArrows } from '../features/auditing';
import { CopyAnts } from '../features/clipboard/CopyAnts';
import { PainterAnts } from '../features/clipboard/PainterButton';
import { useFormatPainter } from '../features/clipboard/formatPainter';
import { PasteOptions } from '../features/clipboard/PasteOptions';
import { CellEditor } from '../features/editing/CellEditor';
import { RefOutlines } from '../features/editing/RefOutlines';
import { useEditingGrid } from '../features/editing/useEditingGrid';
import { fillKeyDown } from '../features/fill/fill';
import { FilterButtons, filterKeyDown } from '../features/filter';
import { OutlineBars, OutlineFrame, outlineKeyDown } from '../features/outline';
import { ChartLayer } from '../features/charts';
import { PictureLayer, usePicturePaste } from '../features/pictures';
import { PivotButtons } from '../features/pivot';
import { FillHandle } from '../features/fill/FillHandle';
import { fillHandleDown } from '../features/fill/handleDrag';
import { findKeyDown } from '../features/find/find';
import { formatKeyDown } from '../features/format/formatKeys';
import { Grid } from '../features/grid/Grid';
import { cellAt } from '../features/grid/pointer';
import { linkHover, linkKeyDown, linkPointerDown } from '../features/links';
import {
  CommentLayer,
  CommentMarks,
  commentHover,
  commentsKeyDown,
  NoteLayer,
  NoteMarks,
  noteHover,
  notesKeyDown,
} from '../features/notes';
import { sizingKeyDown } from '../features/sizing/sizingMenu';
import {
  ValidationCircles,
  ValidationLayer,
  listKeyDown,
  useEntryCheck,
} from '../features/validation';
import { PageBreakPreview } from '../features/view/PageBreakPreview';
import { useDataTables } from '../features/whatIf/dataTableCommands';
import type { GridOverlay } from '../shared/grid/contracts';
import { useSheetsStore } from '../shared/store/store';

import { usePageSetupShifts } from '../features/pageSetup';
import { tableKeyDown, TotalRowLayer, useTableEntries, useTableShifts } from '../features/tables';
import { formulasKeyDown } from './formulaKeys';
import { openCellMenu, openHeaderMenu } from './gridMenus';

/** Drawn over the cells in every pane, in this order. */
const OVERLAYS: readonly GridOverlay[] = [
  RefOutlines,
  PageBreakPreview,
  CopyAnts,
  PainterAnts,
  TraceArrows,
  FillHandle,
  FilterButtons,
  PivotButtons,
  ValidationCircles,
  NoteMarks,
  CommentMarks,
  ChartLayer,
  PictureLayer,
];

/**
 * The grid, with what the features add to it: conditional formats, the
 * cell editor, its keys and its outlines, the header menus, and the keys
 * that hide rows and columns or format cells.
 */
export function SheetGrid() {
  const store = useSheetsStore();
  const editing = useEditingGrid();
  useEntryCheck();
  useDataTables();
  useTableShifts();
  usePageSetupShifts();
  useTableEntries();
  const cellsRef = useRef<HTMLDivElement>(null);
  const decorators = useMemo(() => [tableDecorator(store), cfDecorator(store)], [store]);
  useClipboardEvents(store, cellsRef);
  usePicturePaste(store, cellsRef);
  useFormatPainter(store, cellsRef);
  const cellProps: HTMLAttributes<HTMLDivElement> = {
    ...editing.cellProps,
    onContextMenu: (event) => openCellMenu(store, event),
    onPointerMove: (event) => {
      const box = event.currentTarget.getBoundingClientRect();
      const cell = cellAt(store, event.clientX - box.left, event.clientY - box.top);
      linkHover(store, cell, event.currentTarget);
      noteHover(store, cell);
      commentHover(store, cell);
    },
    onPointerLeave: () => {
      noteHover(store, null);
      commentHover(store, null);
    },
    onKeyDown: (event) => {
      editing.cellProps.onKeyDown?.(event);
      if (event.defaultPrevented) return;
      if (
        clipboardKeyDown(store, event) ||
        cellsKeyDown(store, event) ||
        autoSumKeyDown(store, event) ||
        fillKeyDown(store, event) ||
        findKeyDown(store, event) ||
        sizingKeyDown(store, event) ||
        formatKeyDown(store, event) ||
        filterKeyDown(store, event) ||
        outlineKeyDown(store, event) ||
        flashFillKeyDown(store, event) ||
        listKeyDown(store, event) ||
        tableKeyDown(store, event) ||
        linkKeyDown(store, event) ||
        notesKeyDown(store, event) ||
        commentsKeyDown(store, event) ||
        formulasKeyDown(store, event)
      )
        event.preventDefault();
    },
  };
  return (
    <OutlineFrame>
      <Grid
        cellProps={cellProps}
        colHeaderProps={{ onContextMenu: (event) => openHeaderMenu(store, 'cols', event) }}
        rowHeaderProps={{ onContextMenu: (event) => openHeaderMenu(store, 'rows', event) }}
        onCellPointerDown={(cell, event) =>
          fillHandleDown(store, cell, event) ??
          linkPointerDown(store, cell, event) ??
          editing.onCellPointerDown(cell, event)
        }
        overlays={OVERLAYS}
        decorators={decorators}
        cellsRef={cellsRef}
      >
        {(geometry) => (
          <>
            <CellEditor geometry={geometry} />
            <PasteOptions geometry={geometry} />
            <ValidationLayer geometry={geometry} />
            <NoteLayer geometry={geometry} />
            <CommentLayer geometry={geometry} />
            <TotalRowLayer geometry={geometry} />
            <OutlineBars geometry={geometry} />
          </>
        )}
      </Grid>
    </OutlineFrame>
  );
}
