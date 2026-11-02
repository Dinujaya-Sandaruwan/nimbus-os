import { useState } from 'react';

import { formulaToInput, inputToFormula } from '../../logic/rules';

import { TextBox } from './fields';

/**
 * A box holding a value or `=` formula. It keeps what's typed, so "1."
 * stays "1." on the way to "1.5", and hands back the rule formula.
 */
export function ValueBox({
  label,
  formula,
  onChange,
}: {
  label: string;
  formula: string;
  onChange: (formula: string) => void;
}) {
  const [text, setText] = useState(formula === '' ? '' : formulaToInput(formula));
  return (
    <TextBox
      label={label}
      value={text}
      onChange={(value) => {
        setText(value);
        onChange(value.trim() === '' ? '' : inputToFormula(value));
      }}
    />
  );
}

/** A box for a formula, shown with its `=`, handed back without it. */
export function FormulaBox({
  label,
  formula,
  onChange,
}: {
  label: string;
  formula: string;
  onChange: (formula: string) => void;
}) {
  const [text, setText] = useState(formula === '' ? '' : `=${formula}`);
  return (
    <TextBox
      label={label}
      value={text}
      onChange={(value) => {
        setText(value);
        onChange(value.trim().replace(/^=/, ''));
      }}
    />
  );
}
