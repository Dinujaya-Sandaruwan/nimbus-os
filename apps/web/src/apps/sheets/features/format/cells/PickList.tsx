import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';

import styles from './FormatCells.module.css';

export interface PickOption {
  value: string;
  text: string;
  style?: CSSProperties;
}

/**
 * A list to pick one entry from, as Format Cells' Category and Type lists:
 * click an entry, or move through them with the arrow keys.
 */
export function PickList({
  label,
  options,
  value,
  onPick,
  short,
}: {
  label: string;
  options: readonly PickOption[];
  /** The entry picked; none is when no entry has it. */
  value: string | undefined;
  onPick: (value: string) => void;
  /** Half the height, for a list sharing its column. */
  short?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const index = options.findIndex((option) => option.value === value);

  useLayoutEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const onKeyDown = (event: KeyboardEvent) => {
    const step =
      event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowUp'
          ? -1
          : event.key === 'Home'
            ? -options.length
            : event.key === 'End'
              ? options.length
              : 0;
    if (!step) return;
    event.preventDefault();
    const next = options[Math.min(options.length - 1, Math.max(0, index + step))];
    if (next) onPick(next.value);
  };

  return (
    <div
      ref={ref}
      className={short ? `${styles.list} ${styles.short}` : styles.list}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      {options.map((option) => (
        <div
          key={option.value}
          role="option"
          aria-selected={option.value === value}
          className={styles.option}
          style={option.style}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            ref.current?.focus();
            onPick(option.value);
          }}
        >
          {option.text}
        </div>
      ))}
    </div>
  );
}
