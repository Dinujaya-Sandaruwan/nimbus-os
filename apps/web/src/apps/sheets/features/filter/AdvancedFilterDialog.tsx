import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import dialog from '@/components/office/Dialog.module.css';
import { Check, Field, Radio, Section } from '@/components/office/DialogFields';

import type { RangeRef } from '../../shared/model/address';

import { REFERENCE_MESSAGE, type AdvancedFilterRequest } from './advancedFilter';
import styles from './FilterDialogs.module.css';
import { PendingButton } from './PendingButton';
import { usePending } from './usePending';

/** What Advanced Filter opens on, as references typed in its boxes. */
export interface AdvancedFilterFields {
  list: string;
  criteria?: string;
  copyTo?: string;
  copy?: boolean;
  unique?: boolean;
}

/**
 * Advanced Filter: filter a list in place, or copy its records to another
 * location, by a criteria range, keeping only unique records if asked.
 * `parseRange` reads a reference typed in a box. `onOk` may return a
 * promise while the filter runs.
 */
export function AdvancedFilterDialog({
  initial,
  parseRange,
  onOk,
  onCancel,
}: {
  initial: AdvancedFilterFields;
  parseRange: (text: string) => RangeRef | undefined;
  onOk: (request: Omit<AdvancedFilterRequest, 'evaluate'>) => unknown;
  onCancel: () => void;
}) {
  const id = useId();
  const [copy, setCopy] = useState(initial.copy ?? false);
  const [list, setList] = useState(initial.list);
  const [criteria, setCriteria] = useState(initial.criteria ?? '');
  const [copyTo, setCopyTo] = useState(initial.copyTo ?? '');
  const [unique, setUnique] = useState(initial.unique ?? false);
  const [error, setError] = useState<string>();

  const { run, pending, spinning } = usePending(() => {
    const listRange = parseRange(list.trim());
    const criteriaRange = criteria.trim() ? parseRange(criteria.trim()) : undefined;
    const copyRange = copy ? parseRange(copyTo.trim()) : undefined;
    if (!listRange || (criteria.trim() && !criteriaRange) || (copy && !copyRange)) {
      setError(REFERENCE_MESSAGE);
      return;
    }
    return onOk({
      list: listRange,
      ...(criteriaRange ? { criteria: criteriaRange } : {}),
      ...(copyRange ? { copyTo: copyRange } : {}),
      unique,
    });
  });

  const box = (label: string, value: string, set: (text: string) => void, disabled = false) => (
    <Field label={label} htmlFor={`${id}-${label}`}>
      <input
        id={`${id}-${label}`}
        className={dialog.input}
        value={value}
        spellCheck={false}
        disabled={disabled}
        onChange={(event) => {
          set(event.target.value);
          setError(undefined);
        }}
      />
    </Field>
  );

  return (
    <Dialog
      title="Advanced Filter"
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
      <div className={styles.stack}>
        <Section title="Action">
          <Radio
            label="Filter the list, in-place"
            name={`${id}-action`}
            checked={!copy}
            onChange={() => setCopy(false)}
          />
          <Radio
            label="Copy to another location"
            name={`${id}-action`}
            checked={copy}
            onChange={() => setCopy(true)}
          />
        </Section>
        {box('List range:', list, setList)}
        {box('Criteria range:', criteria, setCriteria)}
        {box('Copy to:', copyTo, setCopyTo, !copy)}
        <Check label="Unique records only" checked={unique} onChange={setUnique} />
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
