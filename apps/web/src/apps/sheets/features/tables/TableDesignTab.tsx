import { Maximize2, Palette, Table2 } from 'lucide-react';
import { useState } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonCheck } from '@/components/office/RibbonFields';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import type { OfficeTheme } from '@/components/office/theme';

import type { RangeRef } from '../../shared/model/address';
import type { Table } from '../../shared/model/table';

import { ConvertToRangeDialog } from './ConvertToRangeDialog';
import type { DialogResult } from './RangeDialog';
import { ResizeTableDialog } from './ResizeTableDialog';
import styles from './TableDesignTab.module.css';
import { TableNameField } from './TableNameField';
import { TableStyleGallery } from './TableStyleGallery';
import { usePending } from './usePending';

/** The Table Style Options check boxes, by what each turns on. */
export type TableToggle =
  | 'headerRow'
  | 'totalsRow'
  | 'bandedRows'
  | 'firstColumn'
  | 'lastColumn'
  | 'bandedColumns'
  | 'filterButton';

const CHECKS: readonly (readonly [TableToggle, string])[][] = [
  [
    ['headerRow', 'Header Row'],
    ['totalsRow', 'Total Row'],
    ['bandedRows', 'Banded Rows'],
  ],
  [
    ['firstColumn', 'First Column'],
    ['lastColumn', 'Last Column'],
    ['bandedColumns', 'Banded Columns'],
  ],
  [['filterButton', 'Filter Button']],
];

function isOn(table: Table, toggle: TableToggle): boolean {
  if (toggle === 'headerRow' || toggle === 'totalsRow') return table[toggle];
  if (toggle === 'filterButton') return table.autoFilter !== undefined;
  return table.style[toggle];
}

/**
 * The contextual Table Design tab, shown while the selection is in
 * `table`: its name, Resize Table, Convert to Range, the Table Style
 * Options and the styles gallery. Each change goes to a callback; the
 * store applies it (with `setTotalsRow`, `planResize`,
 * `planConvertToRange`…) and hands back the changed table.
 */
export function TableDesignTab({
  table,
  theme,
  onRename,
  onResize,
  onConvertToRange,
  onToggle,
  onStyle,
  onNewTableStyle,
  onNewPivotTableStyle,
}: {
  table: Table;
  theme?: OfficeTheme;
  onRename: (name: string) => string | undefined;
  onResize: (range: RangeRef) => DialogResult;
  onConvertToRange: () => void | Promise<void>;
  onToggle: (toggle: TableToggle, on: boolean) => void | Promise<void>;
  onStyle: (name: string | null) => void | Promise<void>;
  onNewTableStyle: () => void;
  onNewPivotTableStyle: () => void;
}) {
  const [dialog, setDialog] = useState<'resize' | 'convert' | null>(null);
  const close = () => setDialog(null);
  const { busy, showing, run } = usePending();
  const options = {
    ...table.style,
    headerRow: table.headerRow,
    totalsRow: table.totalsRow,
  };

  return (
    <>
      <RibbonGroup label="Properties">
        <Rows>
          <Row>
            <TableNameField key={table.id} name={table.name} onRename={onRename} />
          </Row>
          <Row>
            <RibbonButton
              label="Resize Table"
              icon={<Maximize2 size={14} />}
              showLabel
              tip="Resize this table by adding or removing rows and columns."
              onClick={() => setDialog('resize')}
            />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Tools">
        <RibbonButton
          label="Convert to Range"
          icon={<Table2 size={14} />}
          showLabel
          tip="Convert this table into a normal range of cells. All the data is kept."
          onClick={() => setDialog('convert')}
        />
      </RibbonGroup>
      <RibbonGroup label="Table Style Options">
        <div className={styles.checks} aria-busy={busy || undefined}>
          {CHECKS.map((column, index) => (
            <div key={index} className={styles.checkColumn}>
              {column.map(([toggle, label]) => (
                <RibbonCheck
                  key={toggle}
                  label={label}
                  checked={isOn(table, toggle)}
                  disabled={busy || (toggle === 'filterButton' && !table.headerRow)}
                  onChange={(on) => run(() => onToggle(toggle, on))}
                />
              ))}
            </div>
          ))}
          {showing && <span className={styles.spinner} role="status" aria-label="Working" />}
        </div>
      </RibbonGroup>
      <RibbonGroup label="Table Styles">
        <RibbonButton
          label="Quick Styles"
          icon={<Palette size={22} />}
          size="large"
          tip="Pick a visual style for the table."
          panel={(closePanel) => (
            <TableStyleGallery
              selected={table.style.name}
              options={options}
              theme={theme}
              onPick={async (name) => {
                await onStyle(name);
                closePanel();
              }}
              onNewTableStyle={() => {
                closePanel();
                onNewTableStyle();
              }}
              onNewPivotTableStyle={() => {
                closePanel();
                onNewPivotTableStyle();
              }}
            />
          )}
        />
      </RibbonGroup>
      {dialog === 'resize' && (
        <ResizeTableDialog range={table.range} onOk={onResize} onClose={close} />
      )}
      {dialog === 'convert' && <ConvertToRangeDialog onYes={onConvertToRange} onClose={close} />}
    </>
  );
}
