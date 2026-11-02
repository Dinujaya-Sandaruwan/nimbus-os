/** Table Design and Table Layout, which show while a table's selected. */
import {
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Columns3,
  Grid2x2,
  PaintBucket,
  Rows3,
  SquareSplitHorizontal,
  TableCellsMerge,
  Trash2,
} from 'lucide-react';

import { ColorIcon, ColorPalette } from '@/components/office/ColorPalette';
import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonCheck } from '@/components/office/RibbonFields';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';
import { resolveColor } from '@/components/office/color';

import type { LineStyle, TableElement } from '../../shared/model/types';
import { TABLE_STYLES } from '../../shared/render/table';
import { usePalette } from '../../shared/store/hooks';
import { deleteSelected } from '../../shared/store/ops';
import { useSlidesApi } from '../../shared/store/store';
import { setFill } from '../../shared/store/style';
import { GalleryTile, RibbonStrip } from '../../shared/ui/Gallery';

import {
  deleteColumns,
  deleteRows,
  distributeColumns,
  distributeRows,
  insertColumn,
  insertRow,
  mergeCells,
  setBorders,
  splitCells,
  type BorderKind,
} from './tableOps';
import styles from './tables.module.css';
import { changeTable, useTable } from './useTableArea';

function StylePreview({ accent }: { accent: string }) {
  const palette = usePalette();
  const color = resolveColor(accent, palette) ?? '#888888';
  if (accent === 'none' || accent === 'grid') {
    return (
      <span className={styles.styleTile}>
        {[0, 1, 2, 3].map((row) => (
          <span
            key={row}
            className={styles.styleRow}
            style={accent === 'grid' ? { borderBottom: '1px solid currentColor' } : undefined}
          />
        ))}
      </span>
    );
  }
  const band = resolveColor(`${accent}+60`, palette) ?? color;
  const light = resolveColor(`${accent}+80`, palette) ?? color;
  return (
    <span className={styles.styleTile}>
      <span className={styles.styleRow} style={{ background: color }} />
      <span className={styles.styleRow} style={{ background: band }} />
      <span className={styles.styleRow} style={{ background: light }} />
      <span className={styles.styleRow} style={{ background: band }} />
    </span>
  );
}

const FLAGS: { key: 'firstRow' | 'lastRow' | 'firstCol' | 'bandRow'; label: string }[] = [
  { key: 'firstRow', label: 'Header Row' },
  { key: 'lastRow', label: 'Total Row' },
  { key: 'firstCol', label: 'First Column' },
  { key: 'bandRow', label: 'Banded Rows' },
];

const BLACK_LINE: LineStyle = { fill: { type: 'solid', color: 'text1' }, width: 1 };

export function TableDesignTab() {
  const store = useSlidesApi();
  const table = useTable();
  const palette = usePalette();
  if (!table) return null;
  const change = (patch: Partial<TableElement>, label: string) =>
    changeTableKeeping(store, patch, label);
  const borders = (kind: BorderKind, label: string) =>
    changeTable(store, (each, area) => setBorders(each, area, kind, BLACK_LINE), label);
  return (
    <>
      <RibbonGroup label="Table Style Options">
        <Rows>
          {FLAGS.slice(0, 2).map((flag) => (
            <RibbonCheck
              key={flag.key}
              label={flag.label}
              checked={table[flag.key] === true}
              onChange={(checked) => change({ [flag.key]: checked }, flag.label)}
            />
          ))}
        </Rows>
        <Rows>
          {FLAGS.slice(2).map((flag) => (
            <RibbonCheck
              key={flag.key}
              label={flag.label}
              checked={table[flag.key] === true}
              onChange={(checked) => change({ [flag.key]: checked }, flag.label)}
            />
          ))}
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Table Styles">
        <RibbonStrip label="Table styles">
          {TABLE_STYLES.map((style) => (
            <GalleryTile
              key={style.id}
              label={style.name}
              selected={table.styleId === style.id}
              onClick={() => change({ styleId: style.id }, 'Table Style')}
            >
              <StylePreview accent={style.accent} />
            </GalleryTile>
          ))}
        </RibbonStrip>
        <Rows>
          <RibbonButton
            label="Shading"
            showLabel
            icon={<ColorIcon icon={<PaintBucket size={16} />} color="#ffc000" />}
            tip="Fill the selected cells with a colour."
            panel={(close) => (
              <ColorPalette
                theme={palette}
                value={undefined}
                none={{ label: 'No Fill', value: 'none' }}
                onPick={(color) => {
                  close();
                  setFill(store, color === 'none' ? { type: 'none' } : { type: 'solid', color });
                }}
              />
            )}
          />
          <RibbonButton
            label="Borders"
            showLabel
            icon={<Grid2x2 size={16} />}
            tip="Draw lines around the selected cells."
            menu={() => [
              { label: 'All Borders', onSelect: () => borders('all', 'Borders') },
              { label: 'Outside Borders', onSelect: () => borders('outside', 'Borders') },
              { label: 'Inside Borders', onSelect: () => borders('inside', 'Borders') },
              { label: 'No Border', onSelect: () => borders('none', 'Borders') },
            ]}
          />
        </Rows>
      </RibbonGroup>
    </>
  );
}

function changeTableKeeping(
  store: ReturnType<typeof useSlidesApi>,
  patch: Partial<TableElement>,
  label: string,
): void {
  const state = store.getState();
  const id = state.selection[0];
  if (id) {
    state.updateElements(
      [id],
      (element) => (element.kind === 'table' ? { ...element, ...patch } : element),
      label,
    );
  }
}

export function TableLayoutTab() {
  const store = useSlidesApi();
  const table = useTable();
  if (!table) return null;
  const size = () => store.getState().deck.size.w;
  return (
    <>
      <RibbonGroup label="Rows & Columns">
        <RibbonButton
          label="Delete"
          size="large"
          icon={<Trash2 size={24} />}
          tip="Delete rows, columns or the whole table."
          menu={() => [
            {
              label: 'Delete Rows',
              onSelect: () =>
                changeTable(
                  store,
                  (each, area) => deleteRows(each, area.r0, area.r1) ?? each,
                  'Delete Rows',
                ),
            },
            {
              label: 'Delete Columns',
              onSelect: () =>
                changeTable(
                  store,
                  (each, area) => deleteColumns(each, area.c0, area.c1) ?? each,
                  'Delete Columns',
                ),
            },
            { label: 'Delete Table', onSelect: () => deleteSelected(store) },
          ]}
        />
        <Rows>
          <RibbonButton
            label="Insert Above"
            showLabel
            icon={<ArrowUpToLine size={16} />}
            onClick={() =>
              changeTable(store, (each, area) => insertRow(each, area.r0), 'Insert Row')
            }
          />
          <RibbonButton
            label="Insert Below"
            showLabel
            icon={<ArrowDownToLine size={16} />}
            onClick={() =>
              changeTable(store, (each, area) => insertRow(each, area.r1 + 1), 'Insert Row')
            }
          />
        </Rows>
        <Rows>
          <RibbonButton
            label="Insert Left"
            showLabel
            icon={<ArrowLeftToLine size={16} />}
            onClick={() =>
              changeTable(
                store,
                (each, area) => insertColumn(each, area.c0, size()),
                'Insert Column',
              )
            }
          />
          <RibbonButton
            label="Insert Right"
            showLabel
            icon={<ArrowRightToLine size={16} />}
            onClick={() =>
              changeTable(
                store,
                (each, area) => insertColumn(each, area.c1 + 1, size()),
                'Insert Column',
              )
            }
          />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Merge">
        <RibbonButton
          label="Merge Cells"
          size="large"
          icon={<TableCellsMerge size={24} />}
          tip="Drag across cells first, then join them into one."
          onClick={() => changeTable(store, mergeCells, 'Merge Cells')}
        />
        <RibbonButton
          label="Split Cells"
          size="large"
          icon={<SquareSplitHorizontal size={24} />}
          tip="Take apart a merged cell."
          onClick={() => changeTable(store, splitCells, 'Split Cells')}
        />
      </RibbonGroup>
      <RibbonGroup label="Cell Size">
        <Rows>
          <RibbonButton
            label="Distribute Rows"
            showLabel
            icon={<Rows3 size={16} />}
            onClick={() => changeTable(store, distributeRows, 'Distribute Rows')}
          />
          <RibbonButton
            label="Distribute Columns"
            showLabel
            icon={<Columns3 size={16} />}
            onClick={() => changeTable(store, distributeColumns, 'Distribute Columns')}
          />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Alignment">
        {(
          [
            ['t', 'Align Top', AlignVerticalJustifyStart],
            ['ctr', 'Center Vertically', AlignVerticalJustifyCenter],
            ['b', 'Align Bottom', AlignVerticalJustifyEnd],
          ] as const
        ).map(([anchor, label, Icon]) => (
          <RibbonButton
            key={anchor}
            label={label}
            icon={<Icon size={16} />}
            onClick={() =>
              changeTable(
                store,
                (each, area) => ({
                  ...each,
                  rows: each.rows.map((row, r) => ({
                    ...row,
                    cells: row.cells.map((cell, c) =>
                      r >= area.r0 && r <= area.r1 && c >= area.c0 && c <= area.c1
                        ? { ...cell, anchor }
                        : cell,
                    ),
                  })),
                }),
                label,
              )
            }
          />
        ))}
      </RibbonGroup>
    </>
  );
}
