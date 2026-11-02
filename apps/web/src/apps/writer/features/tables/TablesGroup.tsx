import { Table } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';

import { INSERT_TABLE_DIALOG, insertTable } from './insertTable';
import { TablePicker } from './TablePicker';
import { selectedParagraphs, TEXT_TO_TABLE_DIALOG } from './textToTable';

/** Insert ▸ Tables: a table swept out on the grid, sized in Insert Table…, or made from text. */
export function TablesGroup() {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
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
            canConvert={!!selectedParagraphs(editor)}
            onConvert={() => {
              close();
              run(openDialog(TEXT_TO_TABLE_DIALOG), false);
            }}
          />
        )}
      />
    </RibbonGroup>
  );
}
