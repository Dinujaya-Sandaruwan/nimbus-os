import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import fields from '@/components/office/Dialog.module.css';
import { Field } from '@/components/office/DialogFields';

import { BUILTIN_LISTS, listLabel, parseListEntries } from './customLists';
import styles from './SortDialog.module.css';

/** The first entry of the Custom lists box, which starts a list. */
export const NEW_LIST = 'NEW LIST';

interface Props {
  /** The lists people have added; Excel's built-in ones come first and can't be changed. */
  lists: readonly (readonly string[])[];
  /** The list to select on opening, as the level's current custom list. */
  selected?: readonly string[];
  /** Saves the added, changed and deleted lists, on OK. */
  onListsChange: (lists: string[][]) => void;
  /**
   * Import list from cells: the text of the cells a reference such as
   * `$A$1:$A$5` names, or why it can't be read.
   */
  importFrom?: (reference: string) => string[] | { error: string };
  /** The list chosen on OK, or undefined when NEW LIST was left empty. */
  onOk: (list: string[] | undefined) => void;
  onCancel: () => void;
}

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((entry, i) => entry === b[i]);

/**
 * Custom Lists, as Sort's Order > Custom List opens it: pick a list to
 * sort by, or add, change, delete or import one.
 */
export function CustomListsDialog({
  lists: initial,
  selected,
  onListsChange,
  importFrom,
  onOk,
  onCancel,
}: Props) {
  const id = useId();
  const [lists, setLists] = useState(() => initial.map((list) => [...list]));
  const all = [...BUILTIN_LISTS, ...lists];
  // -1 is NEW LIST; built-in lists come first, then people's.
  const [index, setIndex] = useState(() =>
    selected ? all.findIndex((list) => same(list, selected)) : -1,
  );
  const [entries, setEntries] = useState(() => (index >= 0 ? (all[index] ?? []).join('\n') : ''));
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string>();
  const builtin = index >= 0 && index < BUILTIN_LISTS.length;
  const own = index >= BUILTIN_LISTS.length;

  const select = (next: number) => {
    setIndex(next);
    setEntries(next >= 0 ? (all[next] ?? []).join('\n') : '');
    setError(undefined);
  };

  /** Adds the typed list, or saves changes to the selected one; returns the lists and the selection. */
  const commit = (): [string[][], number] => {
    const parsed = parseListEntries(entries);
    if (builtin || !parsed.length) return [lists, index];
    if (own) {
      const at = index - BUILTIN_LISTS.length;
      if (same(lists[at] ?? [], parsed)) return [lists, index];
      return [lists.map((list, i) => (i === at ? parsed : list)), index];
    }
    return [[...lists, parsed], BUILTIN_LISTS.length + lists.length];
  };

  const add = () => {
    const [next, at] = commit();
    setLists(next);
    setIndex(at);
    setEntries((next[at - BUILTIN_LISTS.length] ?? []).join('\n'));
  };

  const remove = () => {
    if (!own) return;
    setLists(lists.filter((_, i) => i !== index - BUILTIN_LISTS.length));
    select(-1);
  };

  const importList = () => {
    const result = importFrom?.(reference.trim());
    if (!result) return;
    if ('error' in result) {
      setError(result.error);
      return;
    }
    if (!result.length) return;
    setLists([...lists, result]);
    setIndex(BUILTIN_LISTS.length + lists.length);
    setEntries(result.join('\n'));
    setError(undefined);
  };

  const ok = () => {
    const [next, at] = commit();
    const changed =
      next.length !== initial.length || next.some((list, i) => !same(list, initial[i] ?? []));
    if (changed) onListsChange(next);
    onOk(at >= 0 ? [...([...BUILTIN_LISTS, ...next][at] ?? [])] : undefined);
  };

  return (
    <Dialog title="Custom Lists" width={520} onOk={ok} onCancel={onCancel}>
      <div className={styles.stack}>
        <div className={styles.lists}>
          <Field label="Custom lists:" htmlFor={`${id}-lists`}>
            <select
              id={`${id}-lists`}
              className={`${fields.select} ${styles.list}`}
              size={10}
              value={String(index)}
              onChange={(event) => select(Number(event.target.value))}
            >
              <option value="-1">{NEW_LIST}</option>
              {all.map((list, i) => (
                <option key={i} value={String(i)}>
                  {listLabel(list)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="List entries:" htmlFor={`${id}-entries`}>
            <textarea
              id={`${id}-entries`}
              className={`${fields.input} ${styles.entries}`}
              value={entries}
              readOnly={builtin}
              onChange={(event) => setEntries(event.target.value)}
            />
          </Field>
          <div className={styles.side}>
            <button type="button" className={styles.tool} disabled={builtin} onClick={add}>
              Add
            </button>
            <button type="button" className={styles.tool} disabled={!own} onClick={remove}>
              Delete
            </button>
          </div>
        </div>
        {importFrom && (
          <div className={styles.import}>
            <Field label="Import list from cells:" htmlFor={`${id}-import`}>
              <input
                id={`${id}-import`}
                className={fields.input}
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </Field>
            <button
              type="button"
              className={styles.tool}
              disabled={!reference.trim()}
              onClick={importList}
            >
              Import
            </button>
          </div>
        )}
        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}
      </div>
    </Dialog>
  );
}
