/** Small controls the library and readers share. */
import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

import styles from './chrome.module.css';

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className={styles.spinner} aria-label="Loading" />;
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  /** Shows a spinner in the icon's place. */
  busy?: boolean;
  children: ReactNode;
}

export function IconButton({ label, active, busy, children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      className={styles.iconButton}
      aria-label={label}
      title={label}
      data-active={active || undefined}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <Spinner size={15} /> : children}
    </button>
  );
}

export function MessageScreen({
  icon,
  title,
  message,
  action,
  secondary,
}: {
  icon?: ReactNode;
  title: string;
  message: string;
  action?: { label: string; icon?: ReactNode; onClick: () => void };
  secondary?: { label: string; onClick: () => void };
}) {
  return (
    <div className={styles.message} role="alert">
      {icon && <div className={styles.messageIcon}>{icon}</div>}
      <h2 className={styles.messageTitle}>{title}</h2>
      <p className={styles.messageBody}>{message}</p>
      <div className={styles.messageActions}>
        {secondary && (
          <button type="button" className={styles.buttonQuiet} onClick={secondary.onClick}>
            {secondary.label}
          </button>
        )}
        {action && (
          <button type="button" className={styles.buttonPrimary} onClick={action.onClick}>
            {action.icon}
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}

/** A pill control with a stepper either side, for the typography panel. */
export function Stepper({
  label,
  value,
  onDown,
  onUp,
  downLabel,
  upLabel,
}: {
  label: string;
  value: string;
  onDown: () => void;
  onUp: () => void;
  downLabel: ReactNode;
  upLabel: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <div className={styles.stepper}>
        <button type="button" onClick={onDown} aria-label={`Decrease ${label}`}>
          {downLabel}
        </button>
        <span className={styles.stepperValue}>{value}</span>
        <button type="button" onClick={onUp} aria-label={`Increase ${label}`}>
          {upLabel}
        </button>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          aria-label={option.title}
          title={option.title}
          onClick={() => {
            onChange(option.value);
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
