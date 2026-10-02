import { useState } from 'react';

import { Check } from '@/components/office/DialogFields';

import type { RangeRef } from '../../shared/model/address';

import { RangeDialog, type DialogResult } from './RangeDialog';

/**
 * Insert > Table (Ctrl+T): the range to make a table of, guessed from the
 * selection's current region, and whether its first row holds headers.
 * OK hands both to `onOk`, which makes the table or answers with why it
 * can't (as `planCreateTable`'s errors); the dialog closes once it's made.
 */
export function CreateTableDialog({
  range,
  hasHeaders,
  onOk,
  onClose,
}: {
  range: RangeRef;
  hasHeaders: boolean;
  onOk: (range: RangeRef, hasHeaders: boolean) => DialogResult;
  onClose: () => void;
}) {
  const [headers, setHeaders] = useState(hasHeaders);
  return (
    <RangeDialog
      title="Create Table"
      prompt="Where is the data for your table?"
      range={range}
      onOk={(picked) => onOk(picked, headers)}
      onClose={onClose}
    >
      <Check label="My table has headers" checked={headers} onChange={setHeaders} />
    </RangeDialog>
  );
}
