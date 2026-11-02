import { useId } from 'react';

import dialogStyles from '@/components/office/Dialog.module.css';
import { Field, Select } from '@/components/office/DialogFields';

import type { Cfvo, CfvoType } from '../../../../shared/model/conditionalFormat';

/** A labelled text box, as the rule dialogs' value and formula boxes. */
export function TextBox({
  label,
  value,
  disabled,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        className={dialogStyles.input}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

const TYPE_NAMES: Record<CfvoType, string> = {
  min: 'Lowest Value',
  max: 'Highest Value',
  num: 'Number',
  percent: 'Percent',
  percentile: 'Percentile',
  formula: 'Formula',
  autoMin: 'Automatic',
  autoMax: 'Automatic',
};

/** What a newly picked type's box starts with, as Excel fills it in. */
const STARTS: Partial<Record<CfvoType, string>> = {
  num: '0',
  percent: '50',
  percentile: '50',
  formula: '',
};

/**
 * A scale point's Type drop-down and Value box. Lowest, Highest and
 * Automatic need no value, so their box is greyed with what they mean.
 */
export function CfvoField({
  label,
  cfvo,
  types,
  onChange,
}: {
  label: string;
  cfvo: Cfvo;
  types: readonly CfvoType[];
  onChange: (cfvo: Cfvo) => void;
}) {
  const fixed = ['min', 'max', 'autoMin', 'autoMax'].includes(cfvo.type);
  return (
    <div role="group" aria-label={label}>
      <Select
        label={`${label} Type:`}
        value={cfvo.type}
        options={types.map((type) => [type, TYPE_NAMES[type]] as const)}
        onChange={(value) => {
          const type = value as CfvoType;
          const next: Cfvo = { ...cfvo, type };
          if (['min', 'max', 'autoMin', 'autoMax'].includes(type)) delete next.value;
          else if (type !== cfvo.type) next.value = cfvo.value ?? STARTS[type] ?? '';
          onChange(next);
        }}
      />
      <TextBox
        label={`${label} Value:`}
        value={fixed ? `(${TYPE_NAMES[cfvo.type]})` : (cfvo.value ?? '')}
        disabled={fixed}
        onChange={(value) => onChange({ ...cfvo, value: value.replace(/^=/, '') })}
      />
    </div>
  );
}
