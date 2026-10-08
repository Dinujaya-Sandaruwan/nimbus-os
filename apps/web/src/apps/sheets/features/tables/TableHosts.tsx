import { Table } from 'lucide-react';
import { useMemo } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheets, useSheetsStore } from '../../shared/store/store';

import { CreateTableDialog } from './CreateTableDialog';
import { createTable, createTableTargetOf, openCreateTable } from './tableCommands';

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
      onOk={(range, hasHeaders) => createTable(store, range, hasHeaders)}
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
