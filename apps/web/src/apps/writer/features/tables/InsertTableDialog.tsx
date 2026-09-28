import { useState } from 'react';

import { useWriter } from '../../shared/editor/store';
import { defaultUnit, formatLength, parseLength } from '../../shared/model/units';
import { Dialog } from '../../shared/ui/Dialog';
import { Check, Radio, Section } from '../../shared/ui/DialogFields';
import { SpinField } from '../../shared/ui/SpinField';

import styles from './InsertTableDialog.module.css';
import {
  DEFAULT_TABLE,
  insertTable,
  MAX_COLUMNS,
  MAX_ROWS,
  tableMemory,
  type TableFit,
} from './insertTable';

/** The widest fixed column Word takes: 22 inches. */
const MAX_WIDTH = 1584;

const count = {
  format: (value: number) => String(value),
  parse: (text: string) => (/^\s*\d+\s*$/.test(text) ? Number(text) : null),
  step: 1,
  min: 1,
};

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
  const [unit] = useState(() => defaultUnit());
  const fixed = choice.fit.kind === 'fixed' ? choice.fit : null;
  const setFit = (fit: TableFit) => setChoice({ ...choice, fit });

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
            {...count}
            max={MAX_COLUMNS}
            onChange={(columns) => setChoice({ ...choice, columns })}
          />
          <SpinField
            label="Number of rows:"
            value={choice.rows}
            {...count}
            max={MAX_ROWS}
            onChange={(rows) => setChoice({ ...choice, rows })}
          />
        </div>
      </Section>
      <Section title="AutoFit behavior">
        <div className={styles.fixed}>
          <Radio
            label="Fixed column width:"
            name="fit"
            checked={!!fixed}
            onChange={() => setFit({ kind: 'fixed', width: null })}
          />
          <SpinField
            label="Column width:"
            value={fixed ? (fixed.width ?? 0) : undefined}
            format={(pt) => (pt ? formatLength(pt, unit) : 'Auto')}
            parse={(text) => (/^\s*auto\s*$/i.test(text) ? 0 : parseLength(text, unit))}
            step={unit === 'in' ? 7.2 : 72 / 25.4}
            min={0}
            max={MAX_WIDTH}
            disabled={!fixed}
            onChange={(width) => setFit({ kind: 'fixed', width: width || null })}
          />
        </div>
        <Radio
          label="AutoFit to contents"
          name="fit"
          checked={choice.fit.kind === 'contents'}
          onChange={() => setFit({ kind: 'contents' })}
        />
        <Radio
          label="AutoFit to window"
          name="fit"
          checked={choice.fit.kind === 'window'}
          onChange={() => setFit({ kind: 'window' })}
        />
      </Section>
      <Check label="Remember dimensions for new tables" checked={remember} onChange={setRemember} />
    </Dialog>
  );
}
