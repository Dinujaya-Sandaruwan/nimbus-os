import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Check, Radio, Section } from '@/components/office/DialogFields';

import styles from './SortDialog.module.css';

/** What Sort Options sets. */
export interface SortChoices {
  caseSensitive: boolean;
  /** Orientation: Sort left to right. */
  byColumns: boolean;
}

/** Sort Options, from the Sort dialog's Options button: case and orientation. */
export function SortOptionsDialog({
  initial,
  onOk,
  onCancel,
}: {
  initial: SortChoices;
  onOk: (choices: SortChoices) => void;
  onCancel: () => void;
}) {
  const [caseSensitive, setCaseSensitive] = useState(initial.caseSensitive);
  const [byColumns, setByColumns] = useState(initial.byColumns);
  return (
    <Dialog
      title="Sort Options"
      width={280}
      onOk={() => onOk({ caseSensitive, byColumns })}
      onCancel={onCancel}
    >
      <div className={styles.stack}>
        <Check label="Case sensitive" checked={caseSensitive} onChange={setCaseSensitive} />
        <Section title="Orientation">
          <Radio
            label="Sort top to bottom"
            name="sort-orientation"
            checked={!byColumns}
            onChange={() => setByColumns(false)}
          />
          <Radio
            label="Sort left to right"
            name="sort-orientation"
            checked={byColumns}
            onChange={() => setByColumns(true)}
          />
        </Section>
      </div>
    </Dialog>
  );
}
