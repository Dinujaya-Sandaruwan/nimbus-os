import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import styles from '@/components/office/Dialog.module.css';
import { Field, Radio, Section } from '@/components/office/DialogFields';

import type { PivotSource } from '../../../shared/model/pivot';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';
import { INVALID_REFERENCE } from '../cache';
import {
  INVALID_DESTINATION,
  parseLocationText,
  parseSourceText,
  type PivotPlace,
} from '../sourceText';

/** What Create PivotTable asks for: the source, and an existing sheet's cell or a new sheet. */
export interface CreatePivotChoice {
  source: PivotSource;
  /** Undefined for New Worksheet. */
  place?: PivotPlace;
}

/**
 * Insert > PivotTable. `onCreate` builds the table and answers with an
 * error to show (a source without headers, say), or nothing when done.
 */
export function CreatePivotDialog({
  source,
  sheet,
  tables,
  location = '',
  onCreate,
  onCancel,
}: {
  /** The Table/Range box's first text: the selection's table, or its current region. */
  source: string;
  /** The active sheet, for references that name none. */
  sheet: string;
  tables: readonly string[];
  location?: string;
  onCreate: (choice: CreatePivotChoice) => string | undefined | Promise<string | undefined>;
  onCancel: () => void;
}) {
  const id = useId();
  const [sourceText, setSourceText] = useState(source);
  const [existing, setExisting] = useState(false);
  const [locationText, setLocationText] = useState(location);
  const [error, setError] = useState<string>();
  const [busy, run] = useBusy();

  const ok = () => {
    const parsed = parseSourceText(sourceText, sheet, tables);
    if (!parsed) {
      setError(INVALID_REFERENCE);
      return;
    }
    const place = existing ? parseLocationText(locationText, sheet) : undefined;
    if (existing && !place) {
      setError(INVALID_DESTINATION);
      return;
    }
    run(async () => {
      setError(await onCreate({ source: parsed, place }));
    });
  };

  return (
    <Dialog
      title="Create PivotTable"
      onOk={ok}
      onCancel={onCancel}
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
      <Section title="Choose the data that you want to analyze">
        <Radio
          label="Select a table or range"
          name={`${id}-source`}
          checked
          onChange={() => undefined}
        />
        <Field label="Table/Range:" htmlFor={`${id}-range`}>
          <input
            id={`${id}-range`}
            className={styles.input}
            value={sourceText}
            spellCheck={false}
            data-autofocus
            onChange={(event) => setSourceText(event.target.value)}
          />
        </Field>
      </Section>
      <Section title="Choose where you want the PivotTable report to be placed">
        <Radio
          label="New Worksheet"
          name={`${id}-place`}
          checked={!existing}
          onChange={() => setExisting(false)}
        />
        <Radio
          label="Existing Worksheet"
          name={`${id}-place`}
          checked={existing}
          onChange={() => setExisting(true)}
        />
        <Field label="Location:" htmlFor={`${id}-location`}>
          <input
            id={`${id}-location`}
            className={styles.input}
            value={locationText}
            spellCheck={false}
            disabled={!existing}
            onChange={(event) => setLocationText(event.target.value)}
          />
        </Field>
      </Section>
      {error && (
        <p className={styles.note} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
