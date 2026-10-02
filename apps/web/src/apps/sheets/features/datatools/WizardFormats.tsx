import { useId, useState } from 'react';

import { DialogButton } from '@/components/office/Dialog';
import { Field, Radio, Section, Select } from '@/components/office/DialogFields';

import { DATE_ORDERS, formatHeading, type ColumnFormat, type DateOrder } from './convert';
import { DataPreview } from './DataPreview';
import styles from './DataTools.module.css';

const ORDER_OPTIONS = DATE_ORDERS.map((order) => [order, order] as const);

/**
 * Step 3: the format of each column, chosen in the preview, and where
 * the columns go. The radios show the first selected column's format
 * and set it for every selected one.
 */
export function WizardFormats({
  rows,
  formats,
  headerRow,
  destination,
  destinationValid,
  onFormats,
  onDestination,
  onAdvanced,
}: {
  rows: readonly (readonly string[])[];
  formats: readonly ColumnFormat[];
  headerRow: boolean;
  destination: string;
  destinationValid: boolean;
  onFormats: (formats: ColumnFormat[]) => void;
  onDestination: (text: string) => void;
  onAdvanced: () => void;
}) {
  const destinationId = useId();
  const width = rows[0]?.length ?? 1;
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [anchor, setAnchor] = useState(0);
  const [lastOrder, setLastOrder] = useState<DateOrder>('MDY');
  const formatOf = (column: number): ColumnFormat => formats[column] ?? { kind: 'general' };
  const first = Math.min(...selected);
  const current = formatOf(Number.isFinite(first) ? first : 0);
  const order = current.kind === 'date' ? current.order : lastOrder;

  const apply = (format: ColumnFormat) => {
    const next = Array.from({ length: Math.max(width, formats.length) }, (_, i) => formatOf(i));
    for (const column of selected) next[column] = format;
    if (format.kind === 'date') setLastOrder(format.order);
    onFormats(next);
  };
  const select = (column: number, how: 'only' | 'add' | 'extend') => {
    if (how === 'extend') {
      const next = new Set<number>();
      for (let i = Math.min(anchor, column); i <= Math.max(anchor, column); i++) next.add(i);
      setSelected(next);
      return;
    }
    const next = how === 'add' ? new Set(selected) : new Set<number>();
    if (how === 'add' && next.has(column) && next.size > 1) next.delete(column);
    else next.add(column);
    setSelected(next);
    setAnchor(column);
  };
  const headings = Array.from({ length: width }, (_, i) => formatHeading(formatOf(i)));
  const skipped = new Set(headings.flatMap((_, i) => (formatOf(i).kind === 'skip' ? [i] : [])));

  return (
    <div className={styles.stack}>
      <div className={styles.columnsTop}>
        <Section title="Column data format">
          <div className={`${styles.stack} ${styles.tight}`} role="radiogroup">
            <Radio
              label="General"
              name="column-format"
              checked={current.kind === 'general'}
              onChange={() => apply({ kind: 'general' })}
            />
            <Radio
              label="Text"
              name="column-format"
              checked={current.kind === 'text'}
              onChange={() => apply({ kind: 'text' })}
            />
            <div className={styles.row}>
              <Radio
                label="Date:"
                name="column-format"
                checked={current.kind === 'date'}
                onChange={() => apply({ kind: 'date', order })}
              />
              <Select
                label="Date order"
                value={order}
                options={ORDER_OPTIONS}
                disabled={current.kind !== 'date'}
                onChange={(value) => apply({ kind: 'date', order: value as DateOrder })}
              />
            </div>
            <Radio
              label="Do not import column (skip)"
              name="column-format"
              checked={current.kind === 'skip'}
              onChange={() => apply({ kind: 'skip' })}
            />
          </div>
        </Section>
        <div className={`${styles.stack} ${styles.aside}`}>
          <p className={styles.note}>
            &apos;General&apos; converts numeric values to numbers, date values to dates, and all
            remaining values to text.
          </p>
          <div className={styles.row}>
            <DialogButton onClick={onAdvanced}>Advanced...</DialogButton>
          </div>
        </div>
      </div>
      <Field label="Destination:" htmlFor={destinationId}>
        <input
          id={destinationId}
          className={styles.text}
          value={destination}
          aria-invalid={!destinationValid || undefined}
          onChange={(event) => onDestination(event.target.value)}
        />
      </Field>
      <DataPreview
        rows={rows}
        headers={headings}
        selected={selected}
        skipped={skipped}
        headerRow={headerRow}
        onSelect={select}
      />
    </div>
  );
}
