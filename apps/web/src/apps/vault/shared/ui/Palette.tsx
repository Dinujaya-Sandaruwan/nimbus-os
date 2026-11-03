import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import styles from './Palette.module.css';

/** Marks the letters a search matched. */
export function Highlighted({ text, positions }: { text: string; positions: readonly number[] }) {
  if (!positions.length) return <>{text}</>;
  const marked = new Set(positions);
  const parts: ReactNode[] = [];
  let run = 0;
  for (let at = 1; at <= text.length; at++) {
    if (at === text.length || marked.has(at) !== marked.has(run)) {
      const part = text.slice(run, at);
      parts.push(marked.has(run) ? <mark key={run}>{part}</mark> : part);
      run = at;
    }
  }
  return <>{parts}</>;
}

interface PaletteProps {
  label: string;
  placeholder: string;
  inputLabel: string;
  listLabel: string;
  query: string;
  onQueryChange: (query: string) => void;
  /** How many rows can be picked. */
  count: number;
  current: number;
  onPick: (index: number) => void;
  onChoose: (index: number, newTab: boolean) => void;
  onClose: () => void;
  /** The rows. */
  children: ReactNode;
  hint: ReactNode;
}

/** The box that drops in over the app for picking one thing by typing a few letters. */
export function Palette({
  label,
  placeholder,
  inputLabel,
  listLabel,
  query,
  onQueryChange,
  count,
  current,
  onPick,
  onChoose,
  onClose,
  children,
  hint,
}: PaletteProps) {
  const list = useRef<HTMLUListElement>(null);

  // Back to where the caret was when dismissed, so typing carries on in the note.
  // Read while rendering, as by the time effects run the input has taken focus.
  const [before] = useState(() => document.activeElement);
  useEffect(
    () => () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    },
    [before],
  );

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const keyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!count) return;
      const by = event.key === 'ArrowDown' ? 1 : -1;
      onPick((current + by + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.nativeEvent.isComposing) onChoose(current, event.metaKey || event.ctrlKey);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <div className={styles.backdrop} onMouseDown={onClose}>
      <div
        className={styles.panel}
        role="dialog"
        aria-label={label}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={keyDown}
      >
        <input
          className={styles.input}
          placeholder={placeholder}
          aria-label={inputLabel}
          autoFocus
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        <ul ref={list} className={styles.list} role="listbox" aria-label={listLabel}>
          {children}
        </ul>
        <div className={styles.hint}>{hint}</div>
      </div>
    </div>
  );
}
