import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import fields from '@/components/office/Dialog.module.css';
import { Check, Field, Radio, Section } from '@/components/office/DialogFields';

import { activeRangeOf, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, useSheetsStore } from '../../shared/store/store';
import { PendingButton } from '../../shared/ui/PendingButton';
import { usePending } from '../../shared/ui/usePending';

import { defaultSeriesOptions, fillSeries, type SeriesOptions } from './fillSeries';
import styles from './SeriesDialog.module.css';

const AXES = [
  ['rows', 'Rows'],
  ['cols', 'Columns'],
] as const;
const TYPES = [
  ['linear', 'Linear'],
  ['growth', 'Growth'],
  ['date', 'Date'],
  ['auto', 'AutoFill'],
] as const;
const UNITS = [
  ['day', 'Day'],
  ['weekday', 'Weekday'],
  ['month', 'Month'],
  ['year', 'Year'],
] as const;

/** A typed number, or undefined when it isn't one. */
const numberOf = (text: string) => {
  const trimmed = text.trim();
  const value = Number(trimmed);
  return trimmed && Number.isFinite(value) ? value : undefined;
};

/**
 * Home > Fill > Series: fills the selection with a linear, growth or date
 * series stepping from its first cells, or AutoFills it, as Excel does.
 */
export function SeriesDialog({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const id = useId();
  const [options, setOptions] = useState(() => {
    const state = store.getState();
    const range = activeRangeOf(state.selection);
    return defaultSeriesOptions(activeSheetOf(state), state.engine.workbook.styles, range);
  });
  const [step, setStep] = useState('1');
  const [stop, setStop] = useState('');
  const [error, setError] = useState<string>();
  const set = (patch: Partial<SeriesOptions>) => setOptions((now) => ({ ...now, ...patch }));

  const { run, pending, spinning } = usePending(() => {
    const stepValue = numberOf(step);
    const stopValue = stop.trim() ? numberOf(stop) : undefined;
    if (options.type !== 'auto' && stepValue === undefined) {
      setError('The step value must be a number.');
      return;
    }
    if (stop.trim() && stopValue === undefined) {
      setError('The stop value must be a number.');
      return;
    }
    // Let the button show it's working before a long series is written.
    return new Promise<void>((resolve) => setTimeout(resolve, 0)).then(() => {
      const state = store.getState();
      const sheet = activeSheetOf(state);
      const { selection } = state;
      const range = activeRangeOf(selection);
      const chosen: SeriesOptions = {
        ...options,
        step: stepValue ?? 1,
        ...(stopValue !== undefined && { stop: stopValue }),
      };
      const filled = state.transact('Series', (tx) => fillSeries(tx, sheet, range, chosen));
      if (filled && filled !== range) state.select(rangeSelection(filled, selection.active));
      onClose();
    });
  });

  const dates = options.type === 'date';
  const stepped = options.type !== 'auto';
  return (
    <Dialog
      title="Series"
      width={400}
      onOk={run}
      onCancel={onClose}
      buttons={
        <>
          <PendingButton primary pending={pending} spinning={spinning} onClick={run}>
            OK
          </PendingButton>
          <PendingButton pending={false} spinning={false} disabled={pending} onClick={onClose}>
            Cancel
          </PendingButton>
        </>
      }
    >
      <div className={styles.groups}>
        <Section title="Series in">
          {AXES.map(([value, label]) => (
            <Radio
              key={value}
              name={`${id}-axis`}
              label={label}
              checked={options.axis === value}
              onChange={() => set({ axis: value })}
            />
          ))}
        </Section>
        <Section title="Type">
          {TYPES.map(([value, label]) => (
            <Radio
              key={value}
              name={`${id}-type`}
              label={label}
              checked={options.type === value}
              onChange={() => set({ type: value })}
            />
          ))}
        </Section>
        <Section title="Date unit">
          {UNITS.map(([value, label]) => (
            <Radio
              key={value}
              name={`${id}-unit`}
              label={label}
              disabled={!dates}
              checked={options.unit === value}
              onChange={() => set({ unit: value })}
            />
          ))}
        </Section>
      </div>
      <Check
        label="Trend"
        checked={options.trend}
        disabled={options.type !== 'linear' && options.type !== 'growth'}
        onChange={(trend) => set({ trend })}
      />
      <div className={styles.values}>
        <Field label="Step value:" htmlFor={`${id}-step`}>
          <input
            id={`${id}-step`}
            className={fields.input}
            value={step}
            disabled={!stepped || options.trend}
            inputMode="decimal"
            onChange={(event) => {
              setStep(event.target.value);
              setError(undefined);
            }}
          />
        </Field>
        <Field label="Stop value:" htmlFor={`${id}-stop`}>
          <input
            id={`${id}-stop`}
            className={fields.input}
            value={stop}
            disabled={!stepped || options.trend}
            inputMode="decimal"
            onChange={(event) => {
              setStop(event.target.value);
              setError(undefined);
            }}
          />
        </Field>
      </div>
      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}
    </Dialog>
  );
}
