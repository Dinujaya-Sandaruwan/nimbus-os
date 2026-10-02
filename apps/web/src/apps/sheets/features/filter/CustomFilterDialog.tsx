import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import dialog from '@/components/office/Dialog.module.css';
import { Field, Radio, Select } from '@/components/office/DialogFields';

import type { CustomFilter } from '../../shared/model/filter';

import type { ColumnKind } from './checklist';
import {
  fromCustomCondition,
  operatorOptions,
  presetConditions,
  toCustomCondition,
  type FilterOperator,
  type FilterPreset,
} from './customOperators';
import styles from './FilterDialogs.module.css';
import { PendingButton } from './PendingButton';
import { usePending } from './usePending';

interface Row {
  operator: FilterOperator | '';
  value: string;
}

function rowsOf(initial: CustomFilter | undefined, preset: FilterPreset | undefined): [Row, Row] {
  const [first, second] = preset
    ? presetConditions(preset)
    : (initial?.conditions ?? []).map(fromCustomCondition);
  return [first ?? { operator: 'equal', value: '' }, second ?? { operator: '', value: '' }];
}

/**
 * Custom AutoFilter: one or two conditions on a column, joined by And or
 * Or, opened on the column's filter or on the comparison a Text, Number
 * or Date Filters item names. The value boxes suggest the column's values. `onOk` gets the filter,
 * or undefined when no comparison is chosen (which clears the column);
 * it may return a promise while the filter applies.
 */
export function CustomFilterDialog({
  column,
  kind,
  values,
  initial,
  preset,
  onOk,
  onCancel,
}: {
  /** The column's header text. */
  column: string;
  kind: ColumnKind;
  /** The column's values as shown, for the value boxes' suggestions. */
  values: readonly string[];
  initial?: CustomFilter;
  /** The menu item chosen, which fills in the comparisons in place of `initial`'s. */
  preset?: FilterPreset;
  onOk: (filter: CustomFilter | undefined) => unknown;
  onCancel: () => void;
}) {
  const id = useId();
  const [rows, setRows] = useState(() => rowsOf(initial, preset));
  const [and, setAnd] = useState(preset ? true : (initial?.and ?? true));
  const operators = operatorOptions(kind);

  const { run, pending, spinning } = usePending(() => {
    const conditions = rows.flatMap(({ operator, value }) =>
      operator ? [toCustomCondition({ operator, value: value.trim() })] : [],
    );
    return onOk(conditions.length ? { kind: 'custom', and, conditions } : undefined);
  });

  const setRow = (index: 0 | 1, patch: Partial<Row>) =>
    setRows((current) => {
      const next: [Row, Row] = [current[0], current[1]];
      next[index] = { ...next[index], ...patch };
      return next;
    });

  const condition = (index: 0 | 1) => {
    const row = rows[index];
    const valueId = `${id}-value-${String(index)}`;
    return (
      <div className={styles.condition} role="group" aria-label={`Condition ${String(index + 1)}`}>
        <Select
          label="Comparison"
          value={row.operator}
          options={operators}
          onChange={(operator) => setRow(index, { operator: operator as FilterOperator })}
        />
        <Field label="Value" htmlFor={valueId}>
          <input
            id={valueId}
            className={dialog.input}
            list={`${id}-values`}
            value={row.value}
            spellCheck={false}
            data-autofocus={index === 0 || undefined}
            onChange={(event) => setRow(index, { value: event.target.value })}
          />
        </Field>
      </div>
    );
  };

  return (
    <Dialog
      title="Custom AutoFilter"
      width={460}
      onOk={run}
      onCancel={onCancel}
      buttons={
        <>
          <PendingButton primary pending={pending} spinning={spinning} onClick={run}>
            OK
          </PendingButton>
          <PendingButton pending={false} spinning={false} disabled={pending} onClick={onCancel}>
            Cancel
          </PendingButton>
        </>
      }
    >
      <div className={styles.stack}>
        <div>
          Show rows where: <span className={styles.column}>{column}</span>
        </div>
        {condition(0)}
        <div className={styles.joins}>
          <Radio label="And" name={`${id}-join`} checked={and} onChange={() => setAnd(true)} />
          <Radio label="Or" name={`${id}-join`} checked={!and} onChange={() => setAnd(false)} />
        </div>
        {condition(1)}
        <p className={`${dialog.note} ${styles.notes}`}>
          Use ? to represent any single character
          <br />
          Use * to represent any series of characters
        </p>
      </div>
      <datalist id={`${id}-values`}>
        {values.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
    </Dialog>
  );
}
