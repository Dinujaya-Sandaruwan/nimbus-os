import { Check, ChevronDown, X } from 'lucide-react';
import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { openContextMenu } from '@/shell/menu/context-menu';

import type { DefinedName } from '../../shared/model/workbook';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import { NameEditor } from './NameEditor';
import { nameHasError, nameValue, scopeLabel } from './nameRules';
import { saveName } from './saveName';
import styles from './Names.module.css';
import { useSelectionRef } from '../../shared/store/useSelectionRef';

type Filter = 'all' | 'sheet' | 'workbook' | 'errors' | 'noErrors' | 'defined' | 'tables';

const FILTERS: readonly [Filter, string][] = [
  ['sheet', 'Names Scoped to Worksheet'],
  ['workbook', 'Names Scoped to Workbook'],
  ['errors', 'Names with Errors'],
  ['noErrors', 'Names without Errors'],
  ['defined', 'Defined Names'],
  ['tables', 'Table Names'],
];

const keyOf = (entry: DefinedName) => `${entry.name.toUpperCase()}|${String(entry.scope ?? '')}`;

/**
 * Name Manager: every name in the workbook with its value, what it refers
 * to, its scope and comment; New, Edit and Delete; a filter; and the
 * Refers to box, which edits the selected name in place.
 */
export function NameManager({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const engine = useSheets((state) => state.engine);
  useSheets((state) => state.revision);
  const { workbook } = engine;
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [editor, setEditor] = useState<{ editing?: DefinedName } | null>(null);
  const [confirm, setConfirm] = useState<'delete' | 'save' | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [pointing, setPointing] = useState(false);
  useSelectionRef(pointing && draft !== null, setDraft);

  const names = workbook.names
    .filter((entry) => !entry.hidden)
    .filter((entry) => {
      switch (filter) {
        case 'sheet':
          return entry.scope !== undefined;
        case 'workbook':
          return entry.scope === undefined;
        case 'errors':
          return nameHasError(engine, entry);
        case 'noErrors':
          return !nameHasError(engine, entry);
        case 'tables':
          return false;
        default:
          return true;
      }
    })
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) ||
        scopeLabel(workbook, a.scope).localeCompare(scopeLabel(workbook, b.scope)),
    );
  const chosen = names.filter((entry) => selected.has(keyOf(entry)));
  const single = chosen.length === 1 ? chosen[0] : undefined;
  const refersTo = draft ?? (single ? `=${single.formula}` : '');

  const pick = (entry: DefinedName, add: boolean) => {
    setDraft(null);
    const key = keyOf(entry);
    setSelected((current) => {
      if (!add) return new Set([key]);
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };
  const commitDraft = () => {
    if (single && draft !== null && draft.replace(/^=/, '') !== single.formula)
      saveName(store, { ...single, formula: draft.replace(/^=/, '') }, single);
    setDraft(null);
  };
  const remove = () => {
    store.getState().transact('Delete Name', (tx) => {
      for (const entry of chosen) tx.deleteName(entry.name, entry.scope);
    });
    setSelected(new Set());
    setConfirm(null);
  };
  const close = () => {
    if (draft !== null && single && draft.replace(/^=/, '') !== single.formula) setConfirm('save');
    else onClose();
  };

  return (
    <>
      <Dialog
        title="Name Manager"
        onOk={close}
        onCancel={close}
        modeless
        width={680}
        buttons={<DialogButton onClick={close}>Close</DialogButton>}
      >
        <div className={styles.toolbar}>
          <DialogButton onClick={() => setEditor({})}>New...</DialogButton>
          <DialogButton disabled={!single} onClick={() => setEditor({ editing: single })}>
            Edit...
          </DialogButton>
          <DialogButton disabled={chosen.length === 0} onClick={() => setConfirm('delete')}>
            Delete
          </DialogButton>
          <button
            type="button"
            className={styles.input}
            aria-label="Filter"
            onClick={(event) =>
              openContextMenu(event, [
                {
                  label: 'Clear Filter',
                  disabled: filter === 'all',
                  onSelect: () => setFilter('all'),
                },
                { type: 'separator' },
                ...FILTERS.map(([id, label]) => ({
                  label,
                  checked: filter === id,
                  onSelect: () => setFilter(id),
                })),
              ])
            }
          >
            Filter <ChevronDown size={12} />
          </button>
        </div>
        <div className={styles.table} role="grid" aria-label="Names" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th style={{ width: '20%' }}>Name</th>
                <th style={{ width: '20%' }}>Value</th>
                <th style={{ width: '28%' }}>Refers To</th>
                <th style={{ width: '14%' }}>Scope</th>
                <th>Comment</th>
              </tr>
            </thead>
            <tbody>
              {names.map((entry) => (
                <tr
                  key={keyOf(entry)}
                  aria-selected={selected.has(keyOf(entry))}
                  onClick={(event) => pick(entry, event.ctrlKey || event.metaKey)}
                  onDoubleClick={() => setEditor({ editing: entry })}
                >
                  <td>{entry.name}</td>
                  <td>{nameValue(engine, entry)}</td>
                  <td>={entry.formula}</td>
                  <td>{scopeLabel(workbook, entry.scope)}</td>
                  <td>{entry.comment}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={styles.refers}>
          <label htmlFor="name-manager-refers">Refers to:</label>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Cancel"
            disabled={draft === null}
            onClick={() => setDraft(null)}
          >
            <X size={14} />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Commit"
            disabled={draft === null}
            onClick={commitDraft}
          >
            <Check size={14} />
          </button>
          <input
            id="name-manager-refers"
            className={styles.input}
            value={refersTo}
            disabled={!single}
            spellCheck={false}
            onFocus={() => setPointing(true)}
            onBlur={() => setPointing(false)}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || draft === null) return;
              event.preventDefault();
              event.stopPropagation();
              commitDraft();
            }}
          />
        </div>
      </Dialog>
      {editor && (
        <NameEditor
          editing={editor.editing}
          onDone={(saved) => {
            setEditor(null);
            if (saved) setSelected(new Set());
          }}
        />
      )}
      {confirm === 'delete' && (
        <Dialog title="Microsoft Excel" onOk={remove} onCancel={() => setConfirm(null)} width={360}>
          {chosen.length === 1
            ? `Are you sure you want to delete the name ${chosen[0]?.name ?? ''}?`
            : 'Are you sure you want to delete the selected names?'}
        </Dialog>
      )}
      {confirm === 'save' && (
        <Dialog
          title="Microsoft Excel"
          onOk={() => {
            commitDraft();
            onClose();
          }}
          onCancel={() => setConfirm(null)}
          width={360}
          buttons={
            <>
              <DialogButton
                primary
                onClick={() => {
                  commitDraft();
                  onClose();
                }}
              >
                Yes
              </DialogButton>
              <DialogButton onClick={onClose}>No</DialogButton>
            </>
          }
        >
          Do you want to save the changes to the name reference?
        </Dialog>
      )}
    </>
  );
}
