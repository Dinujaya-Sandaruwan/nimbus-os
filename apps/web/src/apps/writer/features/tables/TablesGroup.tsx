import { Table } from 'lucide-react';

import { openDialog, useWriter } from '../../shared/editor/store';
import { RibbonButton } from '../../shared/ui/RibbonButton';
import { RibbonGroup } from '../../shared/ui/RibbonGroup';

import { INSERT_TABLE_DIALOG, insertTable } from './insertTable';
import { TablePicker } from './TablePicker';

/** Insert ▸ Tables: a table swept out on the grid, or sized in Insert Table…. */
export function TablesGroup() {
  const run = useWriter((state) => state.run);
  const editor = useWriter((state) => state.editor);
  const fits = insertTable(1, 1, { kind: 'window' })(editor);
  return (
    <RibbonGroup label="Tables">
      <RibbonButton
        label="Table"
        icon={<Table size={28} />}
        size="large"
        tip="Add a table to your document."
        disabled={!fits}
        panel={(close) => (
          <TablePicker
            onInsert={(rows, columns) => {
              close();
              run(insertTable(rows, columns, { kind: 'window' }));
            }}
            onDialog={() => {
              close();
              run(openDialog(INSERT_TABLE_DIALOG), false);
            }}
          />
        )}
      />
    </RibbonGroup>
  );
}
