import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import styles from '@/components/office/Dialog.module.css';
import { Field, ListPicker, Select } from '@/components/office/DialogFields';

import type {
  PivotBaseItem,
  PivotCache,
  PivotDataField,
  PivotTable,
  ShowValuesAs,
} from '../../../shared/model/pivot';
import { SUMMARY_FUNCTIONS, type SummaryFunction } from '../../../shared/model/summary';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';
import { autoDataName } from '../definition';
import { compareItems, fieldItems, itemKey } from '../items';
import { SHOW_VALUES_AS } from '../showAs';

const TABS = [
  { id: 'summarize', label: 'Summarize Values By' },
  { id: 'showAs', label: 'Show Values As' },
] as const;

/** The Base item list: (previous), (next) and the base field's items, A to Z. */
function baseItems(
  cache: PivotCache,
  field: number,
): { key: string; label: string; item: PivotBaseItem }[] {
  const items = [...fieldItems(cache, field).items].sort(compareItems);
  return [
    { key: 'previous', label: '(previous)', item: { type: 'previous' } },
    { key: 'next', label: '(next)', item: { type: 'next' } },
    ...items.map((item) => ({
      key: `i${itemKey(item.value)}`,
      label: item.label,
      item: { type: 'item' as const, value: item.value },
    })),
  ];
}

const baseKey = (item: PivotBaseItem | undefined) =>
  !item ? '' : item.type === 'item' ? `i${itemKey(item.value)}` : item.type;

/**
 * Value Field Settings: the value field's Custom Name, Summarize Values By,
 * Show Values As with its Base field and Base item, and Number Format,
 * which `onNumberFormat` asks for (Format Cells' Number tab).
 */
export function ValueFieldSettingsDialog({
  cache,
  table,
  index,
  onOk,
  onCancel,
  onNumberFormat,
}: {
  cache: PivotCache;
  table: PivotTable;
  /** The value field's index in `table.data`. */
  index: number;
  onOk: (changes: Partial<PivotDataField>) => unknown;
  onCancel: () => void;
  /** Opens Number Format on the code given, answering the chosen code, or nothing on Cancel. */
  onNumberFormat?: (numFmt: string | undefined) => Promise<string | undefined>;
}) {
  const id = useId();
  const data = table.data[index];
  const [tab, setTab] = useState<string>('summarize');
  const [name, setName] = useState(data?.name ?? '');
  const [fn, setFn] = useState<SummaryFunction>(data?.fn ?? 'sum');
  const [showAs, setShowAs] = useState<ShowValuesAs>(data?.showAs ?? 'normal');
  const [baseField, setBaseField] = useState(data?.baseField ?? table.rows[0] ?? 0);
  const [baseItem, setBaseItem] = useState<PivotBaseItem | undefined>(data?.baseItem);
  const [numFmt, setNumFmt] = useState(data?.numFmt);
  const [busy, run] = useBusy();
  const [formatting, format] = useBusy();
  if (!data) return null;

  const base = SHOW_VALUES_AS.find((entry) => entry.id === showAs)?.base ?? 'none';
  const items = baseItems(cache, baseField);
  const sourceName = cache.fields[data.field]?.name ?? '';

  const pickFn = (next: SummaryFunction) => {
    // An automatic name follows the function, as Excel renames "Sum of Sales" to "Count of Sales".
    if (name === autoDataName(cache, fn, data.field))
      setName(autoDataName(cache, next, data.field));
    setFn(next);
  };

  const ok = () =>
    run(() =>
      onOk({
        name: name.trim() || data.name,
        fn,
        showAs,
        baseField: base === 'none' ? undefined : baseField,
        baseItem: base === 'item' ? (baseItem ?? { type: 'previous' }) : undefined,
        numFmt,
      }),
    );

  const fnLabel = SUMMARY_FUNCTIONS.find((entry) => entry.id === fn)?.label ?? '';

  return (
    <Dialog
      title="Value Field Settings"
      onOk={ok}
      onCancel={onCancel}
      tabs={TABS}
      tab={tab}
      onTab={setTab}
      width={380}
      buttons={
        <>
          <div className={styles.left}>
            {onNumberFormat && (
              <BusyButton
                busy={formatting}
                onClick={() =>
                  format(async () => {
                    const chosen = await onNumberFormat(numFmt);
                    if (chosen !== undefined) setNumFmt(chosen);
                  })
                }
              >
                Number Format
              </BusyButton>
            )}
          </div>
          <BusyButton primary busy={busy} onClick={ok}>
            OK
          </BusyButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      <p className={styles.note}>Source Name: {sourceName}</p>
      <Field label="Custom Name:" htmlFor={`${id}-name`}>
        <input
          id={`${id}-name`}
          className={styles.input}
          value={name}
          data-autofocus
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      {tab === 'summarize' ? (
        <ListPicker
          label="Summarize value field by"
          text={fnLabel}
          options={SUMMARY_FUNCTIONS.map((entry) => ({ value: entry.id, text: entry.label }))}
          onText={(text) => {
            const entry = SUMMARY_FUNCTIONS.find(
              (e) => e.label.toLowerCase() === text.toLowerCase(),
            );
            if (entry) pickFn(entry.id);
          }}
        />
      ) : (
        <>
          <Select
            label="Show values as"
            value={showAs}
            options={SHOW_VALUES_AS.map((entry) => [entry.id, entry.label] as const)}
            onChange={(value) => setShowAs(value as ShowValuesAs)}
          />
          <Select
            label="Base field:"
            value={String(baseField)}
            disabled={base === 'none'}
            options={cache.fields.map((field, i) => [String(i), field.name] as const)}
            onChange={(value) => {
              setBaseField(Number(value));
              setBaseItem(undefined);
            }}
          />
          <Select
            label="Base item:"
            value={base === 'item' ? baseKey(baseItem ?? { type: 'previous' }) : ''}
            disabled={base !== 'item'}
            options={items.map((entry) => [entry.key, entry.label] as const)}
            onChange={(value) => setBaseItem(items.find((entry) => entry.key === value)?.item)}
          />
        </>
      )}
    </Dialog>
  );
}
