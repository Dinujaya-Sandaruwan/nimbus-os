import { Columns2, CopyMinus, Zap } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { openRemoveDuplicates, openTextToColumns, runFlashFill } from './dataToolCommands';

/** Data > Flash Fill: fills the active cell's column from the examples typed in it. */
export function FlashFillButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Flash Fill"
      icon={<Zap size={14} />}
      keys="Mod-E"
      tip="Flash Fill: automatically fill in values. Enter a couple of examples you want as output and keep the active cell in the column you want filled in."
      onClick={() => runFlashFill(store)}
    />
  );
}

/** Data > Remove Duplicates: deletes rows that repeat in the columns chosen. */
export function RemoveDuplicatesButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Remove Duplicates"
      icon={<CopyMinus size={14} />}
      tip="Remove Duplicates: delete duplicate rows from a sheet. You can choose which columns should be checked for duplicate information."
      onClick={() => openRemoveDuplicates(store)}
    />
  );
}

/** Data > Text to Columns: splits one column's text into several. */
export function TextToColumnsButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Text to Columns"
      icon={<Columns2 size={22} />}
      size="large"
      tip="Text to Columns: split a single column of text into multiple columns. For example, separate a column of full names into first and last name columns."
      onClick={() => openTextToColumns(store)}
    />
  );
}
