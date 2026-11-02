/**
 * A number box that can be typed in. A controlled `type="number"` input
 * loses what's half typed: "-" isn't a number yet, so its value reads as
 * empty and React writes the old number straight back. This keeps the text
 * while it's being typed and only hands on finished numbers.
 */
import { useState, type ComponentPropsWithoutRef } from 'react';

type InputProps = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'value' | 'onChange'>;

interface NumberInputProps extends InputProps {
  value: number;
  onChange: (value: number) => void;
}

export function NumberInput({ value, onChange, onBlur, ...rest }: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      {...rest}
      type="number"
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = event.target.valueAsNumber;
        if (Number.isFinite(next)) onChange(next);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
