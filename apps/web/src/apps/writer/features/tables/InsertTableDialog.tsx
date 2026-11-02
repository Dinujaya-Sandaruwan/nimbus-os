import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Check, Section } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { useWriter } from '../../shared/editor/store';

import { FitSection } from './FitSection';
import styles from './TableDialogs.module.css';
import {
  COUNT_FIELD,
  DEFAULT_TABLE,
  insertTable,
  MAX_COLUMNS,
  MAX_ROWS,
  tableMemory,
} from './insertTable';

/**
 * Insert ▸ Table ▸ Insert Table…: a table of any size, with its columns a
 * fixed width, fitted to their contents, or fitted to the page.
 */
export function InsertTableDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.run);
  const [choice, setChoice] = useState(() =>
    tableMemory.remember ? tableMemory.choice : DEFAULT_TABLE,
  );
  const [remember, setRemember] = useState(tableMemory.remember);

  return (
    <Dialog
      title="Insert Table"
      width={300}
      onCancel={onClose}
      onOk={() => {
        tableMemory.remember = remember;
        if (remember) tableMemory.choice = choice;
        run(insertTable(choice.rows, choice.columns, choice.fit));
        onClose();
      }}
    >
      <Section title="Table size">
        <div className={styles.fields}>
          <SpinField
            label="Number of columns:"
            value={choice.columns}
            {...COUNT_FIELD}
            max={MAX_COLUMNS}
            onChange={(columns) => setChoice({ ...choice, columns })}
          />
          <SpinField
            label="Number of rows:"
            value={choice.rows}
            {...COUNT_FIELD}
            max={MAX_ROWS}
            onChange={(rows) => setChoice({ ...choice, rows })}
          />
        </div>
      </Section>
      <FitSection fit={choice.fit} onFit={(fit) => setChoice({ ...choice, fit })} />
      <Check label="Remember dimensions for new tables" checked={remember} onChange={setRemember} />
    </Dialog>
  );
}
