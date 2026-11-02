import { useId, useState, type ReactNode } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import styles from '@/components/office/Dialog.module.css';
import { Check, Field, Section, Select } from '@/components/office/DialogFields';

import type { PivotTable, PivotTableOptions } from '../../../shared/model/pivot';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';

const TABS = [
  { id: 'layout', label: 'Layout & Format' },
  { id: 'totals', label: 'Totals & Filters' },
  { id: 'display', label: 'Display' },
] as const;

/** What PivotTable Options changes. */
export type PivotOptionsChange = Pick<
  PivotTable,
  'name' | 'options' | 'rowGrandTotals' | 'colGrandTotals'
>;

/** A checkbox with the text box it switches on, as "For empty cells show:". */
function TextWhen({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  return (
    <div>
      <Check
        label={label}
        checked={value !== undefined}
        onChange={(on) => onChange(on ? '' : undefined)}
      />
      <input
        id={id}
        aria-label={label}
        className={styles.input}
        value={value ?? ''}
        disabled={value === undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}): ReactNode {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        type="number"
        className={styles.input}
        min={min}
        max={max}
        value={value}
        onChange={(event) => {
          const n = Math.round(Number(event.target.value));
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
      />
    </Field>
  );
}

/**
 * PivotTable Options: the table's name, with Layout & Format, Totals &
 * Filters and Display. `onOk` answers an error to show, such as a name
 * already taken, or nothing when done.
 */
export function PivotOptionsDialog({
  table,
  onOk,
  onCancel,
}: {
  table: PivotTable;
  onOk: (change: PivotOptionsChange) => string | undefined | Promise<string | undefined>;
  onCancel: () => void;
}) {
  const id = useId();
  const [tab, setTab] = useState<string>('layout');
  const [name, setName] = useState(table.name);
  const [options, setOptions] = useState(table.options);
  const [rowGrandTotals, setRowGrandTotals] = useState(table.rowGrandTotals);
  const [colGrandTotals, setColGrandTotals] = useState(table.colGrandTotals);
  const [error, setError] = useState<string>();
  const [busy, run] = useBusy();
  const set = (changes: Partial<PivotTableOptions>) => setOptions({ ...options, ...changes });

  const ok = () =>
    run(async () => {
      setError(await onOk({ name: name.trim(), options, rowGrandTotals, colGrandTotals }));
    });

  return (
    <Dialog
      title="PivotTable Options"
      onOk={ok}
      onCancel={onCancel}
      tabs={TABS}
      tab={tab}
      onTab={setTab}
      width={440}
      buttons={
        <>
          <BusyButton primary busy={busy} onClick={ok}>
            OK
          </BusyButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      <Field label="PivotTable Name:" htmlFor={`${id}-name`}>
        <input
          id={`${id}-name`}
          className={styles.input}
          value={name}
          data-autofocus
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      {tab === 'layout' && (
        <>
          <Section title="Layout">
            <Check
              label="Merge and center cells with labels"
              checked={options.mergeLabels}
              onChange={(mergeLabels) => set({ mergeLabels })}
            />
            <NumberField
              label="When in compact form indent row labels (characters):"
              value={options.indent}
              min={0}
              max={127}
              onChange={(indent) => set({ indent })}
            />
            <Select
              label="Display fields in report filter area:"
              value={options.pageOverThenDown ? 'over' : 'down'}
              options={[
                ['down', 'Down, Then Over'],
                ['over', 'Over, Then Down'],
              ]}
              onChange={(value) => set({ pageOverThenDown: value === 'over' })}
            />
            <NumberField
              label="Report filter fields per column:"
              value={options.pageWrap}
              min={0}
              max={255}
              onChange={(pageWrap) => set({ pageWrap })}
            />
          </Section>
          <Section title="Format">
            <TextWhen
              label="For error values show:"
              value={options.errorText}
              onChange={(errorText) => set({ errorText })}
            />
            <TextWhen
              label="For empty cells show:"
              value={options.emptyText}
              onChange={(emptyText) => set({ emptyText })}
            />
            <Check
              label="Autofit column widths on update"
              checked={options.autoFit}
              onChange={(autoFit) => set({ autoFit })}
            />
            <Check
              label="Preserve cell formatting on update"
              checked={options.preserveFormatting}
              onChange={(preserveFormatting) => set({ preserveFormatting })}
            />
          </Section>
        </>
      )}
      {tab === 'totals' && (
        <>
          <Section title="Grand Totals">
            <Check
              label="Show grand totals for rows"
              checked={rowGrandTotals}
              onChange={setRowGrandTotals}
            />
            <Check
              label="Show grand totals for columns"
              checked={colGrandTotals}
              onChange={setColGrandTotals}
            />
          </Section>
          <Section title="Filters">
            <Check
              label="Allow multiple filters per field"
              checked={options.multipleFilters}
              onChange={(multipleFilters) => set({ multipleFilters })}
            />
          </Section>
        </>
      )}
      {tab === 'display' && (
        <Section title="Display">
          <Check
            label="Show expand/collapse buttons"
            checked={options.showDrill}
            onChange={(showDrill) => set({ showDrill })}
          />
          <Check
            label="Display field captions and filter drop downs"
            checked={options.showHeaders}
            onChange={(showHeaders) => set({ showHeaders })}
          />
        </Section>
      )}
      {error && (
        <p className={styles.note} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
