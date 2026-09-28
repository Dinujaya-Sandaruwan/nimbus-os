import { ChevronDown } from 'lucide-react';
import { useId, type RefObject } from 'react';

import { useContextMenu } from '@/shell/menu/context-menu';

import styles from './FindReplaceDialog.module.css';

interface Props {
  label: string;
  value: string;
  /** What was searched for or put in before, newest first. */
  history: readonly string[];
  inputRef: RefObject<HTMLInputElement | null>;
  autoFocus?: boolean;
  onChange: (value: string) => void;
  onFocus?: () => void;
}

/** Find what and Replace with: a box with its label beside it, and what went in it before. */
export function HistoryField({
  label,
  value,
  history,
  inputRef,
  autoFocus,
  onChange,
  onFocus,
}: Props) {
  const id = useId();
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className={styles.history}>
        <input
          ref={inputRef}
          id={id}
          value={value}
          spellCheck={false}
          data-autofocus={autoFocus || undefined}
          onFocus={(event) => {
            event.target.select();
            onFocus?.();
          }}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          aria-label={`${label.replace(/:$/, '')} history`}
          tabIndex={-1}
          disabled={!history.length}
          onClick={(event) => {
            const box = event.currentTarget.parentElement?.getBoundingClientRect();
            if (!box) return;
            useContextMenu.getState().open(
              { x: box.left, y: box.bottom + 2 },
              history.map((text) => ({
                label: text,
                onSelect: () => {
                  onChange(text);
                  inputRef.current?.focus();
                },
              })),
            );
          }}
        >
          <ChevronDown size={12} />
        </button>
      </div>
    </>
  );
}
