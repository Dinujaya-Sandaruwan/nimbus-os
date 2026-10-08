import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Radio } from '@/components/office/DialogFields';

import type { ShiftWay } from '../../shared/store/shifting';
import { useSheetsStore } from '../../shared/store/store';

import { deleteCells, insertCells, naturalWay } from './cells';

/** The Insert or Delete dialog: which way the cells around go. */
function ShiftDialog({
  title,
  ways,
  insert,
  onClose,
}: {
  title: string;
  ways: readonly (readonly [ShiftWay, string])[];
  insert: boolean;
  onClose: () => void;
}) {
  const store = useSheetsStore();
  const [way, setWay] = useState(() => naturalWay(store, insert));
  const ok = () => {
    onClose();
    if (insert) insertCells(store, way);
    else deleteCells(store, way);
  };
  return (
    <Dialog title={title} width={220} onOk={ok} onCancel={onClose}>
      <div role="radiogroup" aria-label={title}>
        {ways.map(([value, label]) => (
          <Radio
            key={value}
            name="shift"
            label={label}
            checked={way === value}
            onChange={() => setWay(value)}
          />
        ))}
      </div>
    </Dialog>
  );
}

/** Insert (Ctrl++ on cells): shift cells right or down, or insert whole rows or columns. */
export function InsertCells({ onClose }: { onClose: () => void }) {
  return (
    <ShiftDialog
      title="Insert"
      insert
      onClose={onClose}
      ways={[
        ['right', 'Shift cells right'],
        ['down', 'Shift cells down'],
        ['rows', 'Entire row'],
        ['cols', 'Entire column'],
      ]}
    />
  );
}

/** Delete (Ctrl+- on cells): shift cells left or up, or delete whole rows or columns. */
export function DeleteCells({ onClose }: { onClose: () => void }) {
  return (
    <ShiftDialog
      title="Delete"
      insert={false}
      onClose={onClose}
      ways={[
        ['left', 'Shift cells left'],
        ['up', 'Shift cells up'],
        ['rows', 'Entire row'],
        ['cols', 'Entire column'],
      ]}
    />
  );
}
