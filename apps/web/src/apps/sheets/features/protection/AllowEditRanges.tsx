import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Field } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';

import type { ProtectedRange } from '../../shared/model/protection';
import { formatRangeList, parseRangeList } from '../../shared/model/rangeList';
import { useSheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

import { PASSWORDS_DIFFER, PROTECT_SHEET, setProtectedRanges } from './commands';
import { hashPassword } from './logic/password';
import { ConfirmPassword, PasswordField, WorkDialog } from './ProtectDialogs';
import styles from './AllowEditRanges.module.css';

/**
 * Review > Allow Edit Ranges (Allow Users to Edit Ranges): the ranges of
 * the sheet showing whose cells may change while it's protected, each
 * with a title and, if it has one, a password typed before they do. New
 * and Modify edit one; the list goes in on OK or Apply, as one step.
 */

/** Excel's words for a Refers to cells box that isn't a reference. */
export const BAD_REFERENCE = 'The reference you typed is not valid.';
/** And for a title another range of the sheet has. */
export const TITLE_TAKEN = 'The title you typed is already in use. Type a different title.';

/** `Range1`, `Range2`, ...: the first title no range of the list has. */
function freshTitle(ranges: readonly ProtectedRange[]): string {
  const taken = new Set(ranges.map((range) => range.name.toUpperCase()));
  let n = 1;
  while (taken.has(`RANGE${String(n)}`)) n++;
  return `Range${String(n)}`;
}

/**
 * New Range or Modify Range: a title, the cells, and an optional password,
 * asked a second time when typed. Left blank, Modify keeps the password
 * the range had.
 */
function RangeEditor({
  editing,
  initial,
  taken,
  onSave,
  onClose,
}: {
  editing: ProtectedRange | undefined;
  initial: { name: string; refersTo: string };
  /** Titles of the list's other ranges, in capitals. */
  taken: ReadonlySet<string>;
  onSave: (range: ProtectedRange) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [refersTo, setRefersTo] = useState(initial.refersTo);
  const [password, setPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const titleId = useId();
  const refersId = useId();

  const save = async (typed: string) => {
    const ranges = parseRangeList(refersTo);
    if (!ranges) return;
    const hash = typed ? await hashPassword(typed) : editing?.password;
    onSave({ name: name.trim(), ranges, ...(hash && { password: hash }) });
  };

  if (confirming)
    return (
      <ConfirmPassword
        first={password}
        onDone={save}
        onMismatch={() => {
          setConfirming(false);
          setProblem(PASSWORDS_DIFFER);
        }}
        onClose={onClose}
      />
    );
  return (
    <WorkDialog
      title={editing ? 'Modify Range' : 'New Range'}
      width={320}
      ready={name.trim() !== '' && refersTo.trim() !== ''}
      onClose={onClose}
      work={async () => {
        if (taken.has(name.trim().toUpperCase())) setProblem(TITLE_TAKEN);
        else if (!parseRangeList(refersTo)) setProblem(BAD_REFERENCE);
        else if (password) setConfirming(true);
        else {
          await save('');
          return true;
        }
        return false;
      }}
    >
      <Field label="Title:" htmlFor={titleId}>
        <input
          id={titleId}
          className={dialog.input}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label="Refers to cells:" htmlFor={refersId}>
        <input
          id={refersId}
          className={dialog.input}
          spellCheck={false}
          value={refersTo}
          onChange={(event) => setRefersTo(event.target.value)}
        />
      </Field>
      <PasswordField label="Range password:" value={password} onChange={setPassword} />
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </WorkDialog>
  );
}

/** Allow Users to Edit Ranges, on the sheet showing when it opened. */
export function AllowEditRangesHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [sheetId] = useState(() => store.getState().activeSheet);
  const [ranges, setRanges] = useState<ProtectedRange[]>(() => [
    ...(sheetOf(store.getState().engine.workbook, sheetId).protectedRanges ?? []),
  ]);
  const [picked, setPicked] = useState<number | null>(null);
  /** The range New (null) or Modify (its index) is editing, while it shows. */
  const [editing, setEditing] = useState<{ index: number | null } | null>(null);
  const [changed, setChanged] = useState(false);

  const change = (next: ProtectedRange[]) => {
    setRanges(next);
    setChanged(true);
  };
  const apply = () => {
    if (changed) setProtectedRanges(store, sheetId, ranges);
    setChanged(false);
  };
  const current = editing?.index == null ? undefined : ranges[editing.index];
  const others = ranges.filter((_, index) => index !== editing?.index);

  return (
    <>
      <Dialog
        title="Allow Users to Edit Ranges"
        width={460}
        onOk={() => {
          apply();
          onClose();
        }}
        onCancel={onClose}
        buttons={
          <>
            <DialogButton
              primary
              onClick={() => {
                apply();
                onClose();
              }}
            >
              OK
            </DialogButton>
            <DialogButton onClick={onClose}>Cancel</DialogButton>
            <DialogButton disabled={!changed} onClick={apply}>
              Apply
            </DialogButton>
          </>
        }
      >
        <p className={styles.caption}>Ranges unlocked by a password when sheet is protected:</p>
        <div className={styles.body}>
          <div className={styles.table} role="grid" aria-label="Ranges" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '40%' }}>Title</th>
                  <th>Refers to cells</th>
                </tr>
              </thead>
              <tbody>
                {ranges.map((range, index) => (
                  <tr
                    key={range.name}
                    aria-selected={picked === index}
                    onClick={() => setPicked(index)}
                    onDoubleClick={() => setEditing({ index })}
                  >
                    <td>{range.name}</td>
                    <td>{formatRangeList(range.ranges)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.side}>
            <DialogButton onClick={() => setEditing({ index: null })}>New...</DialogButton>
            <DialogButton disabled={picked === null} onClick={() => setEditing({ index: picked })}>
              Modify...
            </DialogButton>
            <DialogButton
              disabled={picked === null}
              onClick={() => {
                change(ranges.filter((_, index) => index !== picked));
                setPicked(null);
              }}
            >
              Delete
            </DialogButton>
          </div>
        </div>
        <div className={styles.footer}>
          <DialogButton
            onClick={() => {
              apply();
              store.getState().openDialog(PROTECT_SHEET);
            }}
          >
            Protect Sheet...
          </DialogButton>
        </div>
      </Dialog>
      {editing && (
        <RangeEditor
          editing={current}
          initial={
            current
              ? { name: current.name, refersTo: formatRangeList(current.ranges) }
              : {
                  name: freshTitle(ranges),
                  refersTo: formatRangeList(store.getState().selection.ranges),
                }
          }
          taken={new Set(others.map((range) => range.name.toUpperCase()))}
          onSave={(range) => {
            const index = editing.index;
            change(
              index === null
                ? [...ranges, range]
                : ranges.map((each, at) => (at === index ? range : each)),
            );
            setPicked(index ?? ranges.length);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
