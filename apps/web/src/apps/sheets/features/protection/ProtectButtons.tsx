import { Lock, LockKeyhole, LockOpen, SquarePen } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheets, useSheetsStore } from '../../shared/store/store';

import {
  activeProtection,
  ALLOW_EDIT_RANGES,
  PROTECT_SHEET,
  PROTECT_WORKBOOK,
  unprotectSheet,
  unprotectWorkbook,
} from './commands';

/** Review > Protect Sheet, which reads Unprotect Sheet while the sheet showing is protected. */
export function ProtectSheetButton() {
  const store = useSheetsStore();
  const on = useSheets((state) => activeProtection(state) !== undefined);
  return on ? (
    <RibbonButton
      label="Unprotect Sheet"
      icon={<LockOpen size={22} />}
      size="large"
      tip="Unprotect this sheet so its locked cells and the rest of it can change again."
      onClick={() => unprotectSheet(store)}
    />
  ) : (
    <RibbonButton
      label="Protect Sheet"
      icon={<Lock size={22} />}
      size="large"
      tip="Prevent unwanted changes from others by limiting their ability to edit. For example, you can prevent people from editing locked cells or making changes to formatting."
      onClick={() => store.getState().openDialog(PROTECT_SHEET)}
    />
  );
}

/** Review > Protect Workbook, pressed while the workbook's structure is protected. */
export function ProtectWorkbookButton() {
  const store = useSheetsStore();
  const on = useSheets((state) => state.engine.workbook.protection !== undefined);
  return (
    <RibbonButton
      label="Protect Workbook"
      icon={<LockKeyhole size={22} />}
      size="large"
      pressed={on}
      tip="Prevent others from making changes to the structure of your workbook, such as adding or deleting sheets."
      onClick={() => {
        if (on) unprotectWorkbook(store);
        else store.getState().openDialog(PROTECT_WORKBOOK);
      }}
    />
  );
}

/** Review > Allow Edit Ranges, which only works while the sheet showing isn't protected. */
export function AllowEditRangesButton() {
  const store = useSheetsStore();
  const on = useSheets((state) => activeProtection(state) !== undefined);
  return (
    <RibbonButton
      label="Allow Edit Ranges"
      icon={<SquarePen size={22} />}
      size="large"
      disabled={on}
      tip="Allow specific people to edit ranges of cells in a protected workbook."
      onClick={() => store.getState().openDialog(ALLOW_EDIT_RANGES)}
    />
  );
}
