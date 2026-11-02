import { Table, Table2 } from 'lucide-react';
import { useMemo } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { showAlert } from '../../shared/store/alert';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import { useActiveTable } from './activeTable';
import { CreateTableDialog } from './CreateTableDialog';
import {
  convertToRange,
  renameTable,
  resizeTable,
  setTableStyle,
  toggleTable,
} from './designCommands';
import { TableDesignTab } from './TableDesignTab';
import { TableStyleGallery } from './TableStyleGallery';
import {
  createTable,
  createTableTargetOf,
  formatAsTable,
  openCreateTable,
  styleNamed,
} from './tableCommands';

/** The Create Table dialog, on the range its target names; it closes once the table is made. */
export function CreateTableHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const raw = useSheets((state) => state.dialogTarget);
  const target = useMemo(() => createTableTargetOf(raw), [raw]);
  if (!target) return null;
  return (
    <CreateTableDialog
      range={target.range}
      hasHeaders={target.hasHeaders}
      onOk={(range, hasHeaders) => createTable(store, range, hasHeaders, styleNamed(target.style))}
      onClose={onClose}
    />
  );
}

/** Insert > Table. */
export function InsertTableButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Table"
      icon={<Table size={22} />}
      size="large"
      tip="Table (Ctrl+T): organise data in a table to sort, filter and format it easily."
      onClick={() => openCreateTable(store)}
    />
  );
}

/** What New Table Style… and New PivotTable Style… say until custom styles come. */
export const CUSTOM_STYLES_MESSAGE = "Custom table styles aren't available yet.";

/** Home > Format as Table: the styles gallery, styling the table at the cell or making one. */
export function FormatAsTableButton() {
  const store = useSheetsStore();
  const notYet = (close: () => void) => () => {
    close();
    showAlert(store, CUSTOM_STYLES_MESSAGE);
  };
  return (
    <RibbonButton
      label="Format as Table"
      icon={<Table2 size={22} />}
      size="large"
      tip="Format as Table: quickly convert a range of cells to a table with its own style."
      panel={(close) => (
        <TableStyleGallery
          onPick={(name) => {
            close();
            if (name !== null) formatAsTable(store, name);
          }}
          onNewTableStyle={notYet(close)}
          onNewPivotTableStyle={notYet(close)}
        />
      )}
    />
  );
}

/** The contextual Table Design tab, on the table at the active cell. */
export function TableDesign() {
  const store = useSheetsStore();
  const table = useActiveTable();
  if (!table) return null;
  const notYet = () => showAlert(store, CUSTOM_STYLES_MESSAGE);
  return (
    <TableDesignTab
      table={table}
      onRename={(name) => renameTable(store, table, name)}
      onResize={(range) => resizeTable(store, table, range)}
      onConvertToRange={() => convertToRange(store, table)}
      onToggle={(toggle, on) => {
        const problem = toggleTable(store, table, toggle, on);
        if (problem) showAlert(store, problem);
      }}
      onStyle={(name) => setTableStyle(store, table, name)}
      onNewTableStyle={notYet}
      onNewPivotTableStyle={notYet}
    />
  );
}
