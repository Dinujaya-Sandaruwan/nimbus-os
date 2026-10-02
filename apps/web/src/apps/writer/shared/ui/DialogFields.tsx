import { ChevronDown } from 'lucide-react';
import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { colorLabel, resolveColor } from '@/components/office/color';
import { ColorPalette } from '@/components/office/ColorPalette';
import { Popover } from '@/components/office/Popover';

import type { Theme } from '../model/types';

import styles from './Dialog.module.css';

/** A control with its label above it. */
export function Field({
  label,
  htmlFor,
  children,
  style,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div className={styles.field} style={style}>
      <label className={styles.fieldLabel} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}

/** A titled run of fields, with a rule after the title as Word draws it. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.section} role="group" aria-label={title}>
      <div className={styles.sectionTitle}>{title}</div>
      {children}
    </div>
  );
}

export interface PickerOption {
  value: string;
  text: string;
  style?: CSSProperties;
}

/**
 * Word's dialog lists: a box to type in over a list that follows it, as
 * the Font dialog's font, style and size.
 */
export function ListPicker({
  label,
  text,
  options,
  onText,
  autoFocus,
}: {
  label: string;
  /** What the box holds; the list selects the option it names or begins. */
  text: string;
  options: readonly PickerOption[];
  onText: (text: string) => void;
  autoFocus?: boolean;
}) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const lower = text.trim().toLowerCase();
  const exact = options.findIndex((option) => option.text.toLowerCase() === lower);
  const selected =
    exact >= 0 || !lower
      ? exact
      : options.findIndex((option) => option.text.toLowerCase().startsWith(lower));

  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = options[Math.min(options.length - 1, Math.max(0, selected + step))];
    if (next) onText(next.text);
  };

  return (
    <Field label={label} htmlFor={id}>
      <div className={styles.picker}>
        <input
          id={id}
          className={styles.input}
          value={text}
          spellCheck={false}
          role="combobox"
          aria-expanded
          aria-controls={`${id}-list`}
          data-autofocus={autoFocus || undefined}
          onChange={(event) => onText(event.target.value)}
          onFocus={(event) => event.target.select()}
          onKeyDown={onKeyDown}
        />
        <div
          ref={list}
          id={`${id}-list`}
          className={styles.pickerList}
          role="listbox"
          aria-label={label}
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              role="option"
              aria-selected={index === selected}
              className={styles.pickerOption}
              style={option.style}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onText(option.text)}
            >
              {option.text}
            </div>
          ))}
        </div>
      </div>
    </Field>
  );
}

/** A dropdown of fixed choices; an empty value shows blank, for a mixed selection. */
export function Select({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: readonly (readonly [value: string, text: string])[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <select
        id={id}
        className={styles.select}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {value === '' && <option value="" />}
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** A checkbox; `undefined` shows it filled in part, for a mixed selection. */
export function Check({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean | undefined;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const ref = useCallback(
    (input: HTMLInputElement | null) => {
      if (input) input.indeterminate = checked === undefined;
    },
    [checked],
  );
  return (
    <label className={styles.check} data-disabled={disabled || undefined}>
      <input
        ref={ref}
        type="checkbox"
        checked={checked === true}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

/** One of a set of choices sharing a `name`, as Word's option buttons. */
export function Radio({
  label,
  name,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  name: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <label className={styles.check} data-disabled={disabled || undefined}>
      <input
        type="radio"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange()}
      />
      {label}
    </label>
  );
}

/** A colour chosen from the palette, shown as a chip and its name. */
export function ColorField({
  label,
  value,
  theme,
  none,
  disabled,
  onChange,
}: {
  label: string;
  /** Undefined for a mixed selection. */
  value: string | undefined;
  theme: Theme;
  none: { label: string; value: string; swatch?: string };
  disabled?: boolean;
  onChange: (color: string) => void;
}) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const hex = value === undefined ? null : (resolveColor(value, theme) ?? none.swatch ?? null);
  const name = value === undefined ? '' : value === none.value ? none.label : colorLabel(value);

  return (
    <Field label={label} htmlFor={id}>
      <button
        id={id}
        type="button"
        className={styles.colorField}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        disabled={disabled}
        onClick={(event) => {
          const button = event.currentTarget;
          setAnchor((current) => (current ? null : button));
        }}
      >
        <span className={styles.colorChip} style={{ background: hex ?? 'transparent' }} />
        <span className={styles.colorName}>{name}</span>
        <ChevronDown size={12} />
      </button>
      {anchor && (
        <Popover anchor={anchor} onClose={close} label={label}>
          <ColorPalette
            theme={theme}
            value={value}
            none={none}
            onPick={(color) => {
              close();
              onChange(color);
            }}
          />
        </Popover>
      )}
    </Field>
  );
}
