import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, Section, Select } from '@/components/office/DialogFields';

import { DEFAULT_NUMBER_SETTINGS, type NumberSettings } from './convert';
import styles from './DataTools.module.css';

const SEPARATORS: readonly (readonly [string, string])[] = [
  ['.', '.'],
  [',', ','],
  ["'", "'"],
  [' ', '(space)'],
];

/**
 * Advanced Text Import Settings, from step 3's Advanced...: how numbers
 * in the text write their decimal point, thousands and negatives. OK is
 * off while both separators are the same character.
 */
export function AdvancedImportDialog({
  value,
  onOk,
  onCancel,
}: {
  value: NumberSettings;
  onOk: (value: NumberSettings) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const clash = draft.decimal === draft.thousands;
  const ok = () => {
    if (!clash) onOk(draft);
  };
  return (
    <Dialog
      title="Advanced Text Import Settings"
      onOk={ok}
      onCancel={onCancel}
      width={340}
      buttons={
        <>
          <DialogButton primary disabled={clash} onClick={ok}>
            OK
          </DialogButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      <div className={styles.stack}>
        <Section title="Settings used to recognize numeric data">
          <div className={styles.stack}>
            <Select
              label="Decimal separator:"
              value={draft.decimal}
              options={SEPARATORS}
              onChange={(decimal) => setDraft({ ...draft, decimal })}
            />
            <Select
              label="Thousands separator:"
              value={draft.thousands}
              options={SEPARATORS}
              onChange={(thousands) => setDraft({ ...draft, thousands })}
            />
            {clash && (
              <p className={styles.note} role="alert">
                The decimal and thousands separators must be different.
              </p>
            )}
            <p className={styles.note}>
              Note: Numbers will be displayed using the numeric settings of your region.
            </p>
            <div className={styles.row}>
              <DialogButton onClick={() => setDraft({ ...DEFAULT_NUMBER_SETTINGS })}>
                Reset
              </DialogButton>
            </div>
          </div>
        </Section>
        <Check
          label="Trailing minus for negative numbers"
          checked={draft.trailingMinus}
          onChange={(trailingMinus) => setDraft({ ...draft, trailingMinus })}
        />
      </div>
    </Dialog>
  );
}
