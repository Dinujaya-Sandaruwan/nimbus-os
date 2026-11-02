import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Columns2,
  Combine,
  Grid2x2X,
  MousePointer2,
  MoveHorizontal,
  MoveVertical,
  Repeat,
  Rows2,
  Scaling,
  Settings2,
  Split,
  TableCellsSplit,
  Type,
} from 'lucide-react';
import { useState } from 'react';
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow,
  deleteTable,
  mergeCells,
  selectedRect,
  splitCell,
} from 'prosemirror-tables';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonSpin } from '@/components/office/RibbonFields';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { selectionPara } from '../../shared/editor/paragraph';
import { activeEditor, activeView, openDialog, useWriter } from '../../shared/editor/store';
import {
  defaultUnit,
  formatLength,
  LENGTH_STEP,
  parseLength,
  PX_PER_PT,
} from '../../shared/model/units';

import {
  alignCells,
  autoFit,
  cellAt,
  columnWidths,
  distributeColumns,
  distributeRows,
  repeatsHeader,
  selectPart,
  setColumnWidth,
  setRowHeight,
  splitTable,
  tableAt,
  tableToText,
  toggleHeaderRows,
  type HorizontalAlign,
  type VerticalAlign,
} from './tableCommands';
import { drawnColumns, rowHeight } from './tableMeasure';
import { TABLE_PROPERTIES_DIALOG } from './TablePropertiesDialog';
import styles from './TableTabs.module.css';

const MAX_LENGTH = 22 * 72;

const VERTICALS: readonly VerticalAlign[] = ['top', 'center', 'bottom'];
const HORIZONTALS: readonly (readonly [HorizontalAlign, typeof AlignLeft])[] = [
  ['left', AlignLeft],
  ['center', AlignCenter],
  ['right', AlignRight],
];

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Table Layout, the tab Word shows beside Table Design while the cursor is in a table. */
export function TableLayoutTab() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const view = useWriter(activeView);
  const [unit] = useState(() => defaultUnit());
  const found = tableAt(editor);
  if (!found) return null;

  const rect = selectedRect(editor);
  const cell = cellAt(editor);
  const row = found.node.child(rect.top);
  const kept = columnWidths(rect, null)[rect.left];
  const measuredWidth = view ? drawnColumns(view)[rect.left] : undefined;
  const width = (kept ?? measuredWidth ?? 0) / PX_PER_PT;
  const height = (row.attrs.height as number | null) ?? (view ? rowHeight(view, rect.top) : 0);
  const valign = (cell?.attrs.valign as VerticalAlign | null) ?? 'top';
  const halign = selectionPara(editor).align ?? 'left';
  const length = {
    format: (pt: number) => formatLength(pt, unit),
    parse: (text: string) => parseLength(text, unit),
    step: LENGTH_STEP[unit],
    min: 0,
    max: MAX_LENGTH,
  };

  const selectMenu = (): MenuEntry[] => [
    { label: 'Select Cell', onSelect: () => run(selectPart('cell')) },
    { label: 'Select Column', onSelect: () => run(selectPart('column')) },
    { label: 'Select Row', onSelect: () => run(selectPart('row')) },
    { label: 'Select Table', onSelect: () => run(selectPart('table')) },
  ];
  const deleteMenu = (): MenuEntry[] => [
    { label: 'Delete Columns', onSelect: () => run(deleteColumn) },
    { label: 'Delete Rows', onSelect: () => run(deleteRow) },
    { label: 'Delete Table', onSelect: () => run(deleteTable) },
  ];
  const fitMenu = (): MenuEntry[] => [
    {
      label: 'AutoFit Contents',
      checked: found.node.attrs.layout === 'autofit',
      onSelect: () => run(autoFit('contents')),
    },
    {
      label: 'AutoFit Window',
      onSelect: () => run(autoFit('window', view ? drawnColumns(view) : [])),
    },
    {
      label: 'Fixed Column Width',
      checked: found.node.attrs.layout === 'fixed',
      onSelect: () => run(autoFit('fixed', view ? drawnColumns(view) : [])),
    },
  ];
  const textMenu = (): MenuEntry[] => [
    { label: 'Separate text with tabs', onSelect: () => run(tableToText('\t')) },
    { label: 'Separate text with commas', onSelect: () => run(tableToText(',')) },
  ];

  return (
    <>
      <RibbonGroup label="Table">
        <Rows>
          <Row>
            <RibbonButton
              label="Select"
              showLabel
              icon={<MousePointer2 size={16} />}
              tip="Select the current cell, row, column or the whole table."
              menu={selectMenu}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Properties"
              showLabel
              icon={<Settings2 size={16} />}
              tip="Change the table's alignment, row height, column width and cell margins."
              onClick={() => run(openDialog(TABLE_PROPERTIES_DIALOG), false)}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Rows & Columns">
        <RibbonButton
          label="Delete"
          size="large"
          icon={<Grid2x2X size={26} />}
          tip="Delete rows, columns or the table."
          menu={deleteMenu}
        />
        <RibbonButton
          label="Insert Above"
          size="large"
          icon={<ArrowUpToLine size={26} />}
          tip="Add a new row directly above the selected row."
          onClick={() => run(addRowBefore)}
        />
        <RibbonButton
          label="Insert Below"
          size="large"
          icon={<ArrowDownToLine size={26} />}
          tip="Add a new row directly below the selected row."
          onClick={() => run(addRowAfter)}
        />
        <Rows>
          <Row>
            <RibbonButton
              label="Insert Left"
              showLabel
              icon={<ArrowLeftToLine size={16} />}
              tip="Add a new column directly to the left of the selected column."
              onClick={() => run(addColumnBefore)}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Insert Right"
              showLabel
              icon={<ArrowRightToLine size={16} />}
              tip="Add a new column directly to the right of the selected column."
              onClick={() => run(addColumnAfter)}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Merge">
        <Rows>
          <Row>
            <RibbonButton
              label="Merge Cells"
              showLabel
              icon={<Combine size={16} />}
              tip="Merge the selected cells into one."
              disabled={!mergeCells(editor)}
              onClick={() => run(mergeCells)}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Split Cells"
              showLabel
              icon={<TableCellsSplit size={16} />}
              tip="Split a merged cell back into the cells it spans."
              disabled={!splitCell(editor)}
              onClick={() => run(splitCell)}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Split Table"
              showLabel
              icon={<Split size={16} />}
              tip="Split the table in two: the row with the cursor starts the second."
              disabled={!splitTable()(editor)}
              onClick={() => run(splitTable())}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Cell Size">
        <RibbonButton
          label="AutoFit"
          size="large"
          icon={<Scaling size={26} />}
          tip="Size the columns to their contents or to the page, or keep them fixed."
          menu={fitMenu}
        />
        <Rows>
          <RibbonSpin
            label="Height"
            icon={<MoveVertical size={15} />}
            value={height}
            {...length}
            onChange={(next) => run(setRowHeight(next > 0 ? next : null), false)}
          />
          <RibbonSpin
            label="Width"
            icon={<MoveHorizontal size={15} />}
            value={width}
            {...length}
            min={7}
            onChange={(next) => run(setColumnWidth(next), false)}
          />
        </Rows>
        <Rows>
          <Row>
            <RibbonButton
              label="Distribute Rows"
              showLabel
              icon={<Rows2 size={16} />}
              tip="Make the selected rows, or all of them, the same height."
              onClick={() => {
                const current = view;
                run(distributeRows((at) => (current ? rowHeight(current, at) : 0)));
              }}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Distribute Columns"
              showLabel
              icon={<Columns2 size={16} />}
              tip="Make the selected columns, or all of them, the same width."
              onClick={() => run(distributeColumns())}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Alignment">
        <div className={styles.alignGrid} role="group" aria-label="Cell alignment">
          {VERTICALS.flatMap((vertical) =>
            HORIZONTALS.map(([horizontal, Icon]) => {
              const label = `Align ${capital(vertical)} ${capital(horizontal)}`;
              return (
                <button
                  key={label}
                  type="button"
                  className={styles.alignButton}
                  title={label}
                  aria-label={label}
                  aria-pressed={valign === vertical && halign === horizontal}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => run(alignCells(vertical, horizontal))}
                >
                  <Icon
                    size={13}
                    style={{
                      alignSelf:
                        vertical === 'top' ? 'start' : vertical === 'bottom' ? 'end' : 'center',
                    }}
                  />
                </button>
              );
            }),
          )}
        </div>
      </RibbonGroup>
      <RibbonGroup label="Data">
        <Rows>
          <Row>
            <RibbonButton
              label="Repeat Header Rows"
              showLabel
              icon={<Repeat size={16} />}
              tip="Repeat the top rows at the start of each page the table runs on to."
              pressed={repeatsHeader(editor)}
              onClick={() => run(toggleHeaderRows())}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Convert to Text"
              showLabel
              icon={<Type size={16} />}
              tip="Turn the table back into paragraphs of text."
              menu={textMenu}
            />
          </Row>
        </Rows>
      </RibbonGroup>
    </>
  );
}
