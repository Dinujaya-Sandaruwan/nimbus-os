import { useState } from 'react';

import { showAlert } from '../../shared/store/alert';
import { useSheetsStore } from '../../shared/store/store';

import {
  PASSWORDS_DIFFER,
  setSheetProtection,
  setWorkbookProtection,
  unlockRangeWith,
  unprotectWith,
} from './commands';
import { hashPassword } from './logic/password';
import { ProtectSheetDialog, ProtectWorkbookDialog, UnprotectDialog } from './ProtectDialogs';

/** The protection dialogs as the app shows them, each acting on the window's store. */

/** Protect Sheet, on the sheet showing when it opened. */
export function ProtectSheetHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [sheetId] = useState(() => store.getState().activeSheet);
  return (
    <ProtectSheetDialog
      onProtect={async (allow, password) => {
        const hash = password === undefined ? undefined : await hashPassword(password);
        setSheetProtection(store, sheetId, { allow, ...(hash && { password: hash }) });
      }}
      onMismatch={() => showAlert(store, PASSWORDS_DIFFER)}
      onClose={onClose}
    />
  );
}

export function ProtectWorkbookHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  return (
    <ProtectWorkbookDialog
      onProtect={async ({ structure }, password) => {
        const hash = password === undefined ? undefined : await hashPassword(password);
        setWorkbookProtection(store, {
          structure,
          windows: false,
          ...(hash && { password: hash }),
        });
      }}
      onMismatch={() => showAlert(store, PASSWORDS_DIFFER)}
      onClose={onClose}
    />
  );
}

export function UnprotectSheetHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  return (
    <UnprotectDialog
      title="Unprotect Sheet"
      onUnprotect={(password) => unprotectWith(store, 'sheet', password)}
      onClose={onClose}
    />
  );
}

export function UnprotectWorkbookHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  return (
    <UnprotectDialog
      title="Unprotect Workbook"
      onUnprotect={(password) => unprotectWith(store, 'workbook', password)}
      onClose={onClose}
    />
  );
}

/** Unlock Range, for the Allow Edit Range a change was refused in (its title the dialog's target). */
export function UnlockRangeHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [title] = useState(() => store.getState().dialogTarget ?? '');
  return (
    <UnprotectDialog
      title="Unlock Range"
      message="A cell you are trying to change is password protected."
      label="Enter password to change this cell:"
      onUnprotect={(password) => unlockRangeWith(store, title, password)}
      onClose={onClose}
    />
  );
}
