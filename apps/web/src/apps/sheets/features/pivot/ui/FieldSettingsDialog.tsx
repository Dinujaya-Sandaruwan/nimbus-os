import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import styles from '@/components/office/Dialog.module.css';
import { Check, Field, Radio, Section } from '@/components/office/DialogFields';

import {
  createPivotField,
  type PivotCache,
  type PivotFieldOptions,
  type PivotTable,
} from '../../../shared/model/pivot';
import { SUMMARY_FUNCTIONS, type SummaryFunction } from '../../../shared/model/summary';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';

const TABS = [
  { id: 'subtotals', label: 'Subtotals & Filters' },
  { id: 'layout', label: 'Layout & Print' },
] as const;

/**
 * Field Settings for a row, column or filter field: its Custom Name,
 * Subtotals (Automatic, None or Custom functions) and its layout.
 */
export function FieldSettingsDialog({
  cache,
  table,
  field,
  onOk,
  onCancel,
}: {
  cache: PivotCache;
  table: PivotTable;
  field: number;
  onOk: (options: PivotFieldOptions) => unknown;
  onCancel: () => void;
}) {
  const id = useId();
  const sourceName = cache.fields[field]?.name ?? '';
  const [tab, setTab] = useState<string>('subtotals');
  const [options, setOptions] = useState(() => table.fields[field] ?? createPivotField());
  const [name, setName] = useState(options.name ?? sourceName);
  const [custom, setCustom] = useState<SummaryFunction[]>(
    Array.isArray(options.subtotals) ? options.subtotals : [],
  );
  const [busy, run] = useBusy();
  const set = (changes: Partial<PivotFieldOptions>) => setOptions({ ...options, ...changes });
  const mode = Array.isArray(options.subtotals) ? 'custom' : options.subtotals;
  const tabular = options.layout === 'tabular';

  const ok = () => {
    const trimmed = name.trim();
    const subtotals = mode === 'custom' ? (custom.length ? custom : 'none') : options.subtotals;
    run(() =>
      onOk({
        ...options,
        subtotals,
        name: trimmed && trimmed !== sourceName ? trimmed : undefined,
      }),
    );
  };

  return (
    <Dialog
      title="Field Settings"
      onOk={ok}
      onCancel={onCancel}
      tabs={TABS}
      tab={tab}
      onTab={setTab}
      width={400}
      buttons={
        <>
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
      {tab === 'subtotals' ? (
        <Section title="Subtotals">
          <Radio
            label="Automatic"
            name={`${id}-sub`}
            checked={mode === 'automatic'}
            onChange={() => set({ subtotals: 'automatic' })}
          />
          <Radio
            label="None"
            name={`${id}-sub`}
            checked={mode === 'none'}
            onChange={() => set({ subtotals: 'none' })}
          />
          <Radio
            label="Custom"
            name={`${id}-sub`}
            checked={mode === 'custom'}
            onChange={() => set({ subtotals: custom })}
          />
          <div role="group" aria-label="Select one or more functions">
            {SUMMARY_FUNCTIONS.map((entry) => (
              <Check
                key={entry.id}
                label={entry.label}
                disabled={mode !== 'custom'}
                checked={custom.includes(entry.id)}
                onChange={(checked) => {
                  const next = SUMMARY_FUNCTIONS.map((e) => e.id).filter((fn) =>
                    fn === entry.id ? checked : custom.includes(fn),
                  );
                  setCustom(next);
                  set({ subtotals: next });
                }}
              />
            ))}
          </div>
        </Section>
      ) : (
        <Section title="Layout">
          <Radio
            label="Show item labels in outline form"
            name={`${id}-layout`}
            checked={!tabular}
            onChange={() => set({ layout: 'outline' })}
          />
          <Check
            label="Display labels from the next field in the same column (compact form)"
            disabled={tabular}
            checked={options.layout === 'compact'}
            onChange={(checked) => set({ layout: checked ? 'compact' : 'outline' })}
          />
          <Check
            label="Display subtotals at the top of each group"
            disabled={tabular}
            checked={options.subtotalTop}
            onChange={(subtotalTop) => set({ subtotalTop })}
          />
          <Radio
            label="Show item labels in tabular form"
            name={`${id}-layout`}
            checked={tabular}
            onChange={() => set({ layout: 'tabular' })}
          />
          <Check
            label="Repeat item labels"
            checked={options.repeatLabels}
            onChange={(repeatLabels) => set({ repeatLabels })}
          />
          <Check
            label="Insert blank line after each item label"
            checked={options.blankRow}
            onChange={(blankRow) => set({ blankRow })}
          />
          <Check
            label="Show items with no data"
            checked={options.showEmpty}
            onChange={(showEmpty) => set({ showEmpty })}
          />
        </Section>
      )}
    </Dialog>
  );
}
