import { useId } from 'react';

import { Check, Section, Select } from '@/components/office/DialogFields';

import styles from './DataTools.module.css';
import type { Delimiters, TextQualifier } from './split';

const QUALIFIERS: readonly (readonly [string, string])[] = [
  ['"', '"'],
  ["'", "'"],
  ['none', '{none}'],
];

const qualifierOf = (value: string): TextQualifier =>
  value === '"' || value === "'" ? value : null;

/** Step 2 for Delimited data: the characters that end a field, and the text qualifier. */
export function WizardDelimiters({
  value,
  onChange,
}: {
  value: Delimiters;
  onChange: (value: Delimiters) => void;
}) {
  const otherId = useId();
  const set = (patch: Partial<Delimiters>) => onChange({ ...value, ...patch });
  return (
    <div className={styles.columnsTop}>
      <Section title="Delimiters">
        <div className={`${styles.stack} ${styles.tight}`}>
          <Check label="Tab" checked={value.tab} onChange={(tab) => set({ tab })} />
          <Check
            label="Semicolon"
            checked={value.semicolon}
            onChange={(semicolon) => set({ semicolon })}
          />
          <Check label="Comma" checked={value.comma} onChange={(comma) => set({ comma })} />
          <Check label="Space" checked={value.space} onChange={(space) => set({ space })} />
          <div className={styles.row}>
            <Check
              label="Other:"
              checked={value.other !== ''}
              // Unticking clears the character; ticking waits for one to be typed.
              onChange={(on) => {
                if (!on) set({ other: '' });
                else document.getElementById(otherId)?.focus();
              }}
            />
            <input
              id={otherId}
              className={styles.small}
              aria-label="Other delimiter"
              maxLength={1}
              value={value.other}
              onChange={(event) => set({ other: event.target.value.slice(-1) })}
            />
          </div>
        </div>
      </Section>
      <div className={styles.stack}>
        <Check
          label="Treat consecutive delimiters as one"
          checked={value.consecutive}
          onChange={(consecutive) => set({ consecutive })}
        />
        <Select
          label="Text qualifier:"
          value={value.qualifier ?? 'none'}
          options={QUALIFIERS}
          onChange={(qualifier) => set({ qualifier: qualifierOf(qualifier) })}
        />
      </div>
    </div>
  );
}
