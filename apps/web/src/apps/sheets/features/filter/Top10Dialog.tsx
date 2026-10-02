import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import dialog from '@/components/office/Dialog.module.css';
import { Field, Section, Select } from '@/components/office/DialogFields';

import type { Top10Filter } from '../../shared/model/filter';

import styles from './FilterDialogs.module.css';
import { TOP10_MAX, top10Message } from './top10Limits';
import { PendingButton } from './PendingButton';
import { usePending } from './usePending';

/**
 * Top 10 AutoFilter: show the top or bottom so many items, or percent of
 * them. `onOk` may return a promise while the filter applies.
 */
export function Top10Dialog({
  initial,
  onOk,
  onCancel,
}: {
  initial?: Top10Filter;
  onOk: (filter: Top10Filter) => unknown;
  onCancel: () => void;
}) {
  const id = useId();
  const [top, setTop] = useState(initial?.top ?? true);
  const [count, setCount] = useState(String(initial?.value ?? 10));
  const [percent, setPercent] = useState(initial?.percent ?? false);
  const [error, setError] = useState<string>();
  const max = percent ? TOP10_MAX.percent : TOP10_MAX.items;

  const { run, pending, spinning } = usePending(() => {
    const value = Number(count.trim());
    if (!Number.isInteger(value) || value < 1 || value > max) {
      setError(top10Message(max));
      return;
    }
    return onOk({ kind: 'top10', top, percent, value });
  });

  return (
    <Dialog
      title="Top 10 AutoFilter"
      width={380}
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
      <Section title="Show">
        <div className={styles.inline}>
          <Select
            label="Top or bottom"
            value={top ? 'top' : 'bottom'}
            options={[
              ['top', 'Top'],
              ['bottom', 'Bottom'],
            ]}
            onChange={(value) => setTop(value === 'top')}
          />
          <Field label="Count" htmlFor={`${id}-count`}>
            <input
              id={`${id}-count`}
              className={dialog.input}
              type="number"
              min={1}
              max={max}
              value={count}
              data-autofocus
              onChange={(event) => {
                setCount(event.target.value);
                setError(undefined);
              }}
            />
          </Field>
          <Select
            label="Items or percent"
            value={percent ? 'percent' : 'items'}
            options={[
              ['items', 'Items'],
              ['percent', 'Percent'],
            ]}
            onChange={(value) => {
              setPercent(value === 'percent');
              setError(undefined);
            }}
          />
        </div>
      </Section>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
