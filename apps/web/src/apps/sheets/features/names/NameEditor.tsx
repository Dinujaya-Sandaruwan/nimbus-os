import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';

import { getValue } from '../../shared/model/cells';
import type { DefinedName } from '../../shared/model/workbook';
import { activeSheetOf, useSheetsStore, type SheetsStore } from '../../shared/store/store';

import { cleanName, nameProblem, refersToProblem } from './nameRules';
import { saveName } from './saveName';
import styles from './Names.module.css';
import { selectionRef, useSelectionRef } from '../../shared/store/useSelectionRef';

/** The name Define Name suggests: the active cell's text, else the text left of it or above it. */
function suggestedName(store: SheetsStore): string {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { row, col } = state.selection.active;
  for (const [r, c] of [
    [row, col],
    [row, col - 1],
    [row - 1, col],
  ] as const) {
    if (r < 0 || c < 0) continue;
    const value = getValue(sheet, r, c);
    if (typeof value === 'string') return cleanName(value) ?? '';
  }
  return '';
}

/**
 * New Name, and Edit Name from Name Manager: the name, its scope (fixed
 * once made), a comment and what it refers to. Selecting cells while
 * Refers to has the keyboard writes them in. `onDone` says whether it was
 * saved.
 */
export function NameEditor({
  editing,
  onDone,
}: {
  editing?: DefinedName;
  onDone: (saved: boolean) => void;
}) {
  const store = useSheetsStore();
  const id = useId();
  const workbook = store.getState().engine.workbook;
  const [name, setName] = useState(() => editing?.name ?? suggestedName(store));
  const [scope, setScope] = useState(editing?.scope === undefined ? '' : String(editing.scope));
  const [comment, setComment] = useState(editing?.comment ?? '');
  const [refersTo, setRefersTo] = useState(() =>
    editing ? `=${editing.formula}` : selectionRef(store.getState()),
  );
  const [pointing, setPointing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useSelectionRef(pointing, setRefersTo);

  const ok = () => {
    const scopeId = scope === '' ? undefined : Number(scope);
    const why = nameProblem(workbook, name.trim(), scopeId, editing) ?? refersToProblem(refersTo);
    if (why) {
      setProblem(why);
      return;
    }
    const entry: DefinedName = { name: name.trim(), formula: refersTo.trim().replace(/^=/, '') };
    if (scopeId !== undefined) entry.scope = scopeId;
    if (comment.trim()) entry.comment = comment;
    if (editing?.hidden) entry.hidden = true;
    onDone(true);
    saveName(store, entry, editing);
  };

  return (
    <Dialog
      title={editing ? 'Edit Name' : 'New Name'}
      onOk={ok}
      onCancel={() => onDone(false)}
      modeless
      width={400}
    >
      <div className={styles.form}>
        <label htmlFor={`${id}-name`}>Name:</label>
        <input
          id={`${id}-name`}
          className={styles.input}
          value={name}
          data-autofocus
          spellCheck={false}
          onFocus={(event) => {
            setPointing(false);
            event.target.select();
          }}
          onChange={(event) => setName(event.target.value)}
        />
        <label htmlFor={`${id}-scope`}>Scope:</label>
        <select
          id={`${id}-scope`}
          className={styles.input}
          value={scope}
          disabled={editing !== undefined}
          onFocus={() => setPointing(false)}
          onChange={(event) => setScope(event.target.value)}
        >
          <option value="">Workbook</option>
          {workbook.sheets.map((sheet) => (
            <option key={sheet.id} value={String(sheet.id)}>
              {sheet.name}
            </option>
          ))}
        </select>
        <label htmlFor={`${id}-comment`}>Comment:</label>
        <textarea
          id={`${id}-comment`}
          className={styles.comment}
          rows={4}
          value={comment}
          onFocus={() => setPointing(false)}
          onChange={(event) => setComment(event.target.value)}
        />
        <label htmlFor={`${id}-refers`}>Refers to:</label>
        <input
          id={`${id}-refers`}
          className={styles.input}
          value={refersTo}
          spellCheck={false}
          onFocus={() => setPointing(true)}
          onChange={(event) => setRefersTo(event.target.value)}
        />
      </div>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </Dialog>
  );
}

/** New Name on its own, as Define Name opens it from the ribbon. */
export function NewName({ onClose }: { onClose: () => void }) {
  return <NameEditor onDone={onClose} />;
}
