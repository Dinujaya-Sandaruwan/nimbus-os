import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import dialogStyles from '@/components/office/Dialog.module.css';
import { Check, Field, Section, Select } from '@/components/office/DialogFields';

import {
  createValidation,
  type DataValidation,
  type ValidationErrorStyle,
  type ValidationOperator,
  type ValidationType,
} from '../../../shared/model/validation';
import { PendingButton } from '../../../shared/ui/PendingButton';
import {
  boxLabels,
  boxText,
  hasOperator,
  OPERATOR_OPTIONS,
  ruleFromBoxes,
  STYLE_OPTIONS,
  TYPE_OPTIONS,
} from '../logic/dialog';

import styles from './Validation.module.css';
import { ValidationAlertDialog } from './ValidationAlertDialog';

const TABS = [
  { id: 'settings', label: 'Settings' },
  { id: 'input', label: 'Input Message' },
  { id: 'error', label: 'Error Alert' },
] as const;

type Tab = (typeof TABS)[number]['id'];

const boxesOf = (rule: DataValidation): [string, string] => [
  boxText(rule.formula1, rule.type),
  boxText(rule.formula2, rule.type),
];

/**
 * Data > Data Validation: what a cell may hold (Settings), the message
 * shown when it's selected (Input Message) and the alert a wrong value
 * raises (Error Alert). `rule` is the selection's rule, or
 * `createValidation(selection)` when it has none. OK hands back the rule
 * (drop it from the cells when `keepsRule` says so) and whether to apply it
 * to every other cell with the same settings as `rule` had.
 */
export function DataValidationDialog({
  rule,
  canApplyToAll = false,
  onOk,
  onCancel,
}: {
  rule: DataValidation;
  /** Whether the selection had a rule others may share; the check is greyed out otherwise. */
  canApplyToAll?: boolean;
  onOk: (rule: DataValidation, applyToAll: boolean) => unknown;
  onCancel: () => void;
}) {
  const id = useId();
  const [tab, setTab] = useState<Tab>('settings');
  const [draft, setDraft] = useState(rule);
  const [boxes, setBoxes] = useState(() => boxesOf(rule));
  const [applyToAll, setApplyToAll] = useState(false);
  const [problem, setProblem] = useState<string>();

  const set = (patch: Partial<DataValidation>) => setDraft((current) => ({ ...current, ...patch }));
  const labels = boxLabels(draft.type, draft.operator);

  const ok = () => {
    const made = ruleFromBoxes(draft, boxes);
    if ('problem' in made) {
      setTab('settings');
      setProblem(made.problem);
      return undefined;
    }
    return onOk(made.rule, applyToAll);
  };

  const clearAll = () => {
    const blank = createValidation(rule.ranges);
    setDraft(blank);
    setBoxes(['', '']);
  };

  const box = (i: 0 | 1, label: string) => (
    <Field key={label} label={`${label}:`} htmlFor={`${id}-box${String(i)}`}>
      <input
        id={`${id}-box${String(i)}`}
        className={dialogStyles.input}
        value={boxes[i]}
        spellCheck={false}
        onChange={(event) => {
          const text = event.target.value;
          setBoxes((current) => (i === 0 ? [text, current[1]] : [current[0], text]));
        }}
      />
    </Field>
  );

  const text = (key: 'promptTitle' | 'errorTitle', label: string, disabled: boolean) => (
    <Field label={label} htmlFor={`${id}-${key}`}>
      <input
        id={`${id}-${key}`}
        className={dialogStyles.input}
        value={draft[key] ?? ''}
        maxLength={32}
        disabled={disabled}
        onChange={(event) => set({ [key]: event.target.value })}
      />
    </Field>
  );

  const message = (key: 'prompt' | 'error', label: string, disabled: boolean) => (
    <Field label={label} htmlFor={`${id}-${key}`}>
      <textarea
        id={`${id}-${key}`}
        className={`${dialogStyles.input ?? ''} ${styles.message ?? ''}`}
        value={draft[key] ?? ''}
        maxLength={255}
        disabled={disabled}
        onChange={(event) => set({ [key]: event.target.value })}
      />
    </Field>
  );

  return (
    <>
      <Dialog
        title="Data Validation"
        width={420}
        tabs={TABS}
        tab={tab}
        onTab={(next) => setTab(next as Tab)}
        onOk={() => void ok()}
        onCancel={onCancel}
        buttons={
          <>
            <div className={dialogStyles.left}>
              <DialogButton onClick={clearAll}>Clear All</DialogButton>
            </div>
            <PendingButton primary onClick={ok}>
              OK
            </PendingButton>
            <DialogButton onClick={onCancel}>Cancel</DialogButton>
          </>
        }
      >
        {tab === 'settings' && (
          <>
            <Section title="Validation criteria">
              <div className={styles.row}>
                <Select
                  label="Allow:"
                  value={draft.type}
                  options={TYPE_OPTIONS}
                  onChange={(value) => set({ type: value as ValidationType })}
                />
                <Check
                  label="Ignore blank"
                  checked={draft.allowBlank}
                  disabled={draft.type === 'any'}
                  onChange={(allowBlank) => set({ allowBlank })}
                />
              </div>
              {hasOperator(draft.type) && (
                <Select
                  label="Data:"
                  value={draft.operator}
                  options={OPERATOR_OPTIONS}
                  onChange={(value) => set({ operator: value as ValidationOperator })}
                />
              )}
              {draft.type === 'list' && (
                <Check
                  label="In-cell dropdown"
                  checked={draft.inCellDropdown}
                  onChange={(inCellDropdown) => set({ inCellDropdown })}
                />
              )}
              {labels.map((label, i) => box(i === 0 ? 0 : 1, label))}
            </Section>
            <Check
              label="Apply these changes to all other cells with the same settings"
              checked={applyToAll}
              disabled={!canApplyToAll}
              onChange={setApplyToAll}
            />
          </>
        )}
        {tab === 'input' && (
          <>
            <Check
              label="Show input message when cell is selected"
              checked={draft.showInputMessage}
              onChange={(showInputMessage) => set({ showInputMessage })}
            />
            <Section title="When cell is selected, show this input message:">
              {text('promptTitle', 'Title:', !draft.showInputMessage)}
              {message('prompt', 'Input message:', !draft.showInputMessage)}
            </Section>
          </>
        )}
        {tab === 'error' && (
          <>
            <Check
              label="Show error alert after invalid data is entered"
              checked={draft.showErrorMessage}
              onChange={(showErrorMessage) => set({ showErrorMessage })}
            />
            <Section title="When user enters invalid data, show this error alert:">
              <Select
                label="Style:"
                value={draft.errorStyle}
                options={STYLE_OPTIONS}
                disabled={!draft.showErrorMessage}
                onChange={(value) => set({ errorStyle: value as ValidationErrorStyle })}
              />
              {text('errorTitle', 'Title:', !draft.showErrorMessage)}
              {message('error', 'Error message:', !draft.showErrorMessage)}
            </Section>
          </>
        )}
      </Dialog>
      {problem && (
        <ValidationAlertDialog
          alert={{ style: 'stop', title: 'Microsoft Excel', message: problem, buttons: ['ok'] }}
          onButton={() => setProblem(undefined)}
        />
      )}
    </>
  );
}
