import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import styles from '@/components/office/Dialog.module.css';
import { Select } from '@/components/office/DialogFields';

import type {
  PivotCache,
  PivotFilter,
  PivotFilterType,
  PivotTable,
} from '../../../shared/model/pivot';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';
import { fieldName } from '../definition';
import { isLabelFilter, LABEL_FILTERS, VALUE_FILTERS } from '../filters';

const TOP10 = new Set<PivotFilterType>(['count', 'percent', 'sum']);

const choices = (list: typeof LABEL_FILTERS) =>
  list
    .filter((entry) => !TOP10.has(entry.type))
    .map((entry) => [entry.type, entry.label.replace('...', '').toLowerCase()] as const);

/** A number when the text reads as one, else the text: labels compare as either. */
const operand = (text: string): string | number => {
  const n = Number(text);
  return text.trim() !== '' && Number.isFinite(n) ? n : text;
};

/**
 * Label Filter, Value Filter and Top 10 Filter, as the field drop-down's
 * submenus open them, on `type` or on the field's current filter.
 */
export function PivotFilterDialog({
  cache,
  table,
  field,
  type,
  filter,
  onOk,
  onCancel,
}: {
  cache: PivotCache;
  table: PivotTable;
  field: number;
  type: PivotFilterType;
  /** The filter being edited, if the field has one of this kind. */
  filter?: PivotFilter;
  onOk: (filter: PivotFilter) => unknown;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState(filter?.type ?? type);
  const [value1, setValue1] = useState(String(filter?.value1 ?? (TOP10.has(type) ? 10 : '')));
  const [value2, setValue2] = useState(String(filter?.value2 ?? ''));
  const [dataField, setDataField] = useState(filter?.dataField ?? 0);
  const [top, setTop] = useState(filter?.top ?? true);
  const [busy, run] = useBusy();
  const label = isLabelFilter(type);
  const top10 = TOP10.has(type);
  const between = kind.endsWith('Between');
  const name = fieldName(cache, table, field);
  const dataOptions = table.data.map((d, i) => [String(i), d.name] as const);

  const ok = () => {
    const made: PivotFilter = top10
      ? { field, type: kind, value1: Math.max(1, Number(value1) || 10), dataField, top }
      : {
          field,
          type: kind,
          value1: label ? value1 : operand(value1),
          ...(between ? { value2: label ? value2 : operand(value2) } : {}),
          ...(label ? {} : { dataField }),
        };
    run(() => onOk(made));
  };

  const box = (value: string, set: (text: string) => void, aria: string, autoFocus = false) => (
    <input
      className={styles.input}
      aria-label={aria}
      value={value}
      data-autofocus={autoFocus || undefined}
      onChange={(event) => set(event.target.value)}
    />
  );

  const title = top10 ? `Top 10 Filter (${name})` : `${label ? 'Label' : 'Value'} Filter (${name})`;

  return (
    <Dialog
      title={title}
      onOk={ok}
      onCancel={onCancel}
      width={460}
      buttons={
        <>
          <BusyButton primary busy={busy} onClick={ok}>
            OK
          </BusyButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      {top10 ? (
        <div>
          <Select
            label="Show"
            value={top ? 'top' : 'bottom'}
            options={[
              ['top', 'Top'],
              ['bottom', 'Bottom'],
            ]}
            onChange={(value) => setTop(value === 'top')}
          />
          {box(value1, setValue1, 'Number', true)}
          <Select
            label="Of"
            value={kind}
            options={[
              ['count', 'Items'],
              ['percent', 'Percent'],
              ['sum', 'Sum'],
            ]}
            onChange={(value) => setKind(value as PivotFilterType)}
          />
          <Select
            label="by"
            value={String(dataField)}
            options={dataOptions}
            onChange={(value) => setDataField(Number(value))}
          />
        </div>
      ) : (
        <div role="group" aria-label="Show items for which">
          <p className={styles.note}>Show items for which{label ? ' the label' : ''}</p>
          {!label && (
            <Select
              label="Value field"
              value={String(dataField)}
              options={dataOptions}
              onChange={(value) => setDataField(Number(value))}
            />
          )}
          <Select
            label="Condition"
            value={kind}
            options={choices(label ? LABEL_FILTERS : VALUE_FILTERS)}
            onChange={(value) => setKind(value as PivotFilterType)}
          />
          {box(value1, setValue1, between ? 'From' : 'Value', true)}
          {between && (
            <>
              <span className={styles.note}>and</span>
              {box(value2, setValue2, 'To')}
            </>
          )}
          {label && (
            <p className={styles.note}>
              Use ? to represent any single character. Use * to represent any series of characters
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}
