import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import dialogStyles from '@/components/office/Dialog.module.css';
import { Select } from '@/components/office/DialogFields';
import type { OfficeTheme } from '@/components/office/theme';

import type { RangeRef } from '../../../shared/model/address';
import type { CfRule } from '../../../shared/model/conditionalFormat';
import { formatRangeList } from '../../../shared/model/rangeList';
import { PendingButton } from '../../../shared/ui/PendingButton';
import {
  canStopIfTrue,
  entriesToRules,
  moveShown,
  setAppliesTo,
  shownEntries,
  toEntries,
  type ManagerEntry,
} from '../logic/manager';
import { describeRule } from '../logic/rules';

import { RuleDialog } from './rule/RuleDialog';
import { RulePreview } from './RulePreview';
import styles from './RulesManager.module.css';

type Editing = { index: number } | 'new' | undefined;

/**
 * Conditional Formatting Rules Manager: the sheet's rules in priority
 * order, to add, edit, delete, duplicate, reorder, re-aim and stop. OK and
 * Apply hand the whole list to `onApply`; nothing changes before then.
 */
export function RulesManager({
  rules,
  selection,
  theme,
  onApply,
  onClose,
}: {
  rules: readonly CfRule[] | undefined;
  /** The selected cells: Current Selection lists their rules, and New Rule aims at them. */
  selection: RangeRef[];
  theme: OfficeTheme;
  onApply: (rules: CfRule[]) => unknown;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<ManagerEntry[]>(() => toEntries(rules));
  const [scope, setScope] = useState<'selection' | 'sheet'>('selection');
  const [selected, setSelected] = useState<ManagerEntry>();
  const [editing, setEditing] = useState<Editing>();
  const [problem, setProblem] = useState<string>();

  const shown = shownEntries(entries, scope, selection);
  const index = selected ? entries.indexOf(selected) : -1;
  const at = shown.indexOf(index);

  const replace = (i: number, entry: ManagerEntry) => {
    setEntries(entries.map((current, j) => (j === i ? entry : current)));
    if (i === index) setSelected(entry);
  };

  /** OK and Apply: hands over the rules, unless an Applies to box isn't a reference. */
  const commit = (close: boolean) => {
    const result = entriesToRules(entries);
    if ('problem' in result) {
      setProblem(result.problem);
      setSelected(entries[result.index]);
      return undefined;
    }
    setProblem(undefined);
    const done = onApply(result.rules);
    if (!close) return done;
    if (done instanceof Promise) return done.then(onClose);
    onClose();
    return undefined;
  };
  const ok = () => commit(true);
  const save = () => commit(false);

  const remove = () => {
    if (index < 0) return;
    const next = entries.filter((_, i) => i !== index);
    setEntries(next);
    const after = shown[at + 1] ?? shown[at - 1];
    setSelected(after === undefined ? undefined : entries[after]);
  };
  const duplicate = () => {
    if (!selected) return;
    const copy = { rule: structuredClone(selected.rule), appliesTo: selected.appliesTo };
    setEntries([...entries.slice(0, index + 1), copy, ...entries.slice(index + 1)]);
  };

  const editingRule = editing === 'new' ? undefined : editing && entries[editing.index]?.rule;

  return (
    <>
      <Dialog
        title="Conditional Formatting Rules Manager"
        width={640}
        onOk={ok}
        onCancel={onClose}
        buttons={
          <>
            <PendingButton primary onClick={ok}>
              OK
            </PendingButton>
            <DialogButton onClick={onClose}>Close</DialogButton>
            <PendingButton onClick={save}>Apply</PendingButton>
          </>
        }
      >
        <Select
          label="Show formatting rules for:"
          value={scope}
          options={[
            ['selection', 'Current Selection'],
            ['sheet', 'This Worksheet'],
          ]}
          onChange={(value) => setScope(value as 'selection' | 'sheet')}
        />
        <div className={styles.toolbar}>
          <DialogButton onClick={() => setEditing('new')}>New Rule...</DialogButton>
          <DialogButton disabled={index < 0} onClick={() => setEditing({ index })}>
            Edit Rule...
          </DialogButton>
          <DialogButton disabled={index < 0} onClick={remove}>
            Delete Rule
          </DialogButton>
          <DialogButton disabled={index < 0} onClick={duplicate}>
            Duplicate Rule
          </DialogButton>
          <DialogButton
            disabled={at <= 0}
            onClick={() => setEntries(moveShown(entries, shown, index, -1))}
          >
            Move Up
          </DialogButton>
          <DialogButton
            disabled={at < 0 || at >= shown.length - 1}
            onClick={() => setEntries(moveShown(entries, shown, index, 1))}
          >
            Move Down
          </DialogButton>
        </div>
        <div className={styles.table}>
          <table aria-label="Rules" role="grid">
            <thead>
              <tr>
                <th>Rule (applied in order shown)</th>
                <th>Format</th>
                <th>Applies to</th>
                <th>Stop If True</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => {
                const entry = entries[i];
                if (!entry) return null;
                const name = describeRule(entry.rule);
                return (
                  <tr
                    key={i}
                    aria-selected={i === index}
                    onClick={() => setSelected(entry)}
                    onDoubleClick={() => setEditing({ index: i })}
                  >
                    <td>{name}</td>
                    <td>
                      <RulePreview rule={entry.rule} theme={theme} />
                    </td>
                    <td>
                      <input
                        aria-label={`Applies to ${name}`}
                        className={`${dialogStyles.input ?? ''} ${styles.applies ?? ''}`}
                        value={entry.appliesTo}
                        spellCheck={false}
                        onFocus={() => setSelected(entry)}
                        onChange={(event) => replace(i, setAppliesTo(entry, event.target.value))}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Stop If True ${name}`}
                        checked={entry.rule.stopIfTrue}
                        disabled={!canStopIfTrue(entry.rule)}
                        onChange={(event) =>
                          replace(i, {
                            ...entry,
                            rule: { ...entry.rule, stopIfTrue: event.target.checked },
                          })
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {problem !== undefined && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
      </Dialog>
      {editing !== undefined && (
        <RuleDialog
          rule={editingRule}
          ranges={editingRule?.ranges ?? selection}
          theme={theme}
          onOk={(rule) => {
            if (editing === 'new') {
              const made = { rule, appliesTo: formatRangeList(rule.ranges) };
              setEntries([made, ...entries]);
              setSelected(made);
            } else {
              const old = entries[editing.index];
              replace(editing.index, { rule, appliesTo: old?.appliesTo ?? '' });
            }
            setEditing(undefined);
          }}
          onCancel={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
