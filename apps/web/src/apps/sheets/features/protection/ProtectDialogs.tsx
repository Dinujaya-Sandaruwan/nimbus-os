import { useId, useState, type ReactNode } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, Field, Section } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';

import { DEFAULT_PERMISSIONS, type SheetPermissions } from '../../shared/model/protection';
import { PendingButton } from '../../shared/ui/PendingButton';
import { usePending } from '../../shared/ui/usePending';

import styles from './ProtectDialogs.module.css';

/**
 * The protection dialogs: Protect Sheet, Protect Structure and Windows,
 * the Confirm Password that follows when a password was typed, and
 * Unprotect's password prompt. OK spins while its work (hashing the
 * password, which takes a moment) runs, and the dialog closes after.
 */

/** Protect Sheet's list, in Excel's order and words. */
const PERMISSIONS: readonly (readonly [keyof SheetPermissions, string])[] = [
  ['selectLockedCells', 'Select locked cells'],
  ['selectUnlockedCells', 'Select unlocked cells'],
  ['formatCells', 'Format cells'],
  ['formatColumns', 'Format columns'],
  ['formatRows', 'Format rows'],
  ['insertColumns', 'Insert columns'],
  ['insertRows', 'Insert rows'],
  ['insertHyperlinks', 'Insert hyperlinks'],
  ['deleteColumns', 'Delete columns'],
  ['deleteRows', 'Delete rows'],
  ['sort', 'Sort'],
  ['autoFilter', 'Use AutoFilter'],
  ['pivotTables', 'Use PivotTable & PivotChart'],
  ['objects', 'Edit objects'],
  ['scenarios', 'Edit scenarios'],
];

const CAUTION =
  'Caution: If you lose or forget the password, it cannot be recovered. It is advisable to keep a list of passwords and their corresponding workbook and sheet names in a safe place. (Remember that passwords are case-sensitive.)';

/** A password box with its label. */
export function PasswordField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        type="password"
        className={dialog.input}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/** A dialog whose OK runs `work`, spinning until it's done, then closes. */
export function WorkDialog({
  title,
  width,
  ready = true,
  work,
  onClose,
  children,
}: {
  title: string;
  width: number;
  ready?: boolean;
  /** Whether to close: false when another dialog took its place, or it moved on. */
  work: () => Promise<boolean>;
  onClose: () => void;
  children: ReactNode;
}) {
  const { run, pending, spinning } = usePending(async () => {
    if (await work()) onClose();
  });
  const ok = () => {
    if (ready) run();
  };
  return (
    <Dialog
      title={title}
      width={width}
      onOk={ok}
      onCancel={() => {
        if (!pending) onClose();
      }}
      buttons={
        <>
          <PendingButton
            primary
            disabled={!ready}
            pending={pending}
            spinning={spinning}
            onClick={ok}
          >
            OK
          </PendingButton>
          <DialogButton disabled={pending} onClick={onClose}>
            Cancel
          </DialogButton>
        </>
      }
    >
      <div className={styles.body}>{children}</div>
    </Dialog>
  );
}

/**
 * Asks for a new password a second time; `onDone` takes it when both
 * match, and `onMismatch` says they didn't (Excel shows a message).
 */
export function ConfirmPassword({
  first,
  onDone,
  onMismatch,
  onClose,
}: {
  first: string;
  onDone: (password: string) => Promise<void> | void;
  onMismatch: () => void;
  onClose: () => void;
}) {
  const [again, setAgain] = useState('');
  return (
    <WorkDialog
      title="Confirm Password"
      width={320}
      onClose={onClose}
      work={async () => {
        if (again !== first) {
          onMismatch();
          return false;
        }
        await onDone(first);
        return true;
      }}
    >
      <PasswordField label="Reenter password to proceed." value={again} onChange={setAgain} />
      <p className={styles.caution}>{CAUTION}</p>
    </WorkDialog>
  );
}

interface ProtectProps<T> {
  /** Puts protection on, with the password typed (hashing it), or none. */
  onProtect: (settings: T, password: string | undefined) => Promise<void> | void;
  /** The passwords typed didn't match. */
  onMismatch: () => void;
  onClose: () => void;
}

/**
 * Review > Protect Sheet: an optional password, and what everyone may still
 * do on the sheet. Picking "Select locked cells" picks "Select unlocked
 * cells" too, as in Excel, since unlocked ones can always be reached.
 */
export function ProtectSheetDialog({
  onProtect,
  onMismatch,
  onClose,
}: ProtectProps<SheetPermissions>) {
  const [on, setOn] = useState(true);
  const [password, setPassword] = useState('');
  const [allow, setAllow] = useState<SheetPermissions>({ ...DEFAULT_PERMISSIONS });
  const [confirming, setConfirming] = useState(false);
  if (confirming)
    return (
      <ConfirmPassword
        first={password}
        onDone={(typed) => onProtect(allow, typed)}
        onMismatch={onMismatch}
        onClose={onClose}
      />
    );
  const toggle = (key: keyof SheetPermissions, checked: boolean) =>
    setAllow((current) => {
      const next = { ...current, [key]: checked };
      if (key === 'selectLockedCells' && checked) next.selectUnlockedCells = true;
      if (key === 'selectUnlockedCells' && !checked) next.selectLockedCells = false;
      return next;
    });
  return (
    <WorkDialog
      title="Protect Sheet"
      width={300}
      ready={on}
      onClose={onClose}
      work={async () => {
        if (password === '') {
          await onProtect(allow, undefined);
          return true;
        }
        setConfirming(true);
        return false;
      }}
    >
      <Check label="Protect worksheet and contents of locked cells" checked={on} onChange={setOn} />
      <PasswordField label="Password to unprotect sheet:" value={password} onChange={setPassword} />
      <Section title="Allow all users of this worksheet to:">
        <div
          className={styles.allow}
          role="group"
          aria-label="Allow all users of this worksheet to"
        >
          {PERMISSIONS.map(([key, label]) => (
            <Check
              key={key}
              label={label}
              checked={allow[key]}
              onChange={(checked) => toggle(key, checked)}
            />
          ))}
        </div>
      </Section>
    </WorkDialog>
  );
}

/**
 * Review > Protect Workbook (Protect Structure and Windows): keeps sheets
 * from being added, moved, renamed, hidden or deleted. Windows stays off,
 * as since Excel 2013, where each workbook has a window of its own.
 */
export function ProtectWorkbookDialog({
  onProtect,
  onMismatch,
  onClose,
}: ProtectProps<{ structure: boolean }>) {
  const [structure, setStructure] = useState(true);
  const [password, setPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  if (confirming)
    return (
      <ConfirmPassword
        first={password}
        onDone={(typed) => onProtect({ structure }, typed)}
        onMismatch={onMismatch}
        onClose={onClose}
      />
    );
  return (
    <WorkDialog
      title="Protect Structure and Windows"
      width={300}
      ready={structure}
      onClose={onClose}
      work={async () => {
        if (password === '') {
          await onProtect({ structure }, undefined);
          return true;
        }
        setConfirming(true);
        return false;
      }}
    >
      <Section title="Protect workbook for">
        <Check label="Structure" checked={structure} onChange={setStructure} />
        <Check label="Windows" checked={false} disabled onChange={() => undefined} />
      </Section>
      <PasswordField label="Password (optional):" value={password} onChange={setPassword} />
    </WorkDialog>
  );
}

/**
 * Unprotect Sheet, Unprotect Workbook or Unlock Range's password prompt;
 * `onUnprotect` says whether it was right.
 */
export function UnprotectDialog({
  title,
  message,
  label = 'Password:',
  onUnprotect,
  onClose,
}: {
  title: string;
  /** What comes before the box, as Unlock Range explains itself. */
  message?: string;
  label?: string;
  onUnprotect: (password: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [password, setPassword] = useState('');
  return (
    <WorkDialog title={title} width={260} onClose={onClose} work={() => onUnprotect(password)}>
      {message && <p className={styles.message}>{message}</p>}
      <PasswordField label={label} value={password} onChange={setPassword} />
    </WorkDialog>
  );
}
