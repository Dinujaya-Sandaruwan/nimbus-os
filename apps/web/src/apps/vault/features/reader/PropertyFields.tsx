import { X } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

import { isTagKey, itemsToAdd } from './propertyKind';
import own from './Properties.module.css';

const INPUT_TYPES = { text: 'text', number: 'number', date: 'date' } as const;

/**
 * A value that turns into a box when clicked. What's typed is written on Return or on
 * leaving; Escape takes it back. A link in the value still goes where it goes.
 */
export function ValueField({
  label,
  kind,
  value,
  onCommit,
  children,
}: {
  label: string;
  kind: keyof typeof INPUT_TYPES;
  value: string;
  onCommit: (text: string) => void;
  children: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const shown = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  // A box removed from the page may still report losing focus: only the first ending counts.
  const ended = useRef(false);

  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    shown.current?.focus();
  }, [editing]);

  const begin = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('a,[data-note-target]')) return;
    ended.current = false;
    setEditing(true);
  };

  const finish = (box: HTMLInputElement, keep: boolean) => {
    if (ended.current) return;
    ended.current = true;
    setEditing(false);
    // What can't be read, like half a date, isn't a value to write.
    if (keep && !box.validity.badInput && box.value.trim() !== value) onCommit(box.value.trim());
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    refocus.current = true;
    finish(event.currentTarget, event.key === 'Enter');
  };

  if (editing) {
    return (
      <input
        ref={(box) => {
          if (box && document.activeElement !== box) {
            box.focus();
            if (kind === 'text') box.select();
          }
        }}
        className={own.valueBox}
        type={INPUT_TYPES[kind]}
        step={kind === 'number' ? 'any' : undefined}
        defaultValue={value}
        aria-label={label}
        onBlur={(event) => finish(event.currentTarget, true)}
        onKeyDown={keyDown}
      />
    );
  }
  return (
    <div
      ref={shown}
      className={own.value}
      role="button"
      tabIndex={0}
      aria-label={`Edit ${label}`}
      onClick={begin}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        ended.current = false;
        setEditing(true);
      }}
    >
      {children}
    </div>
  );
}

/** A list's items, each with a way to take it out, and a box to add to the end of it. */
export function ListField({
  label,
  propertyKey,
  items,
  onCommit,
  renderItem,
}: {
  label: string;
  propertyKey: string;
  items: readonly string[];
  onCommit: (items: string[]) => void;
  renderItem: (item: string) => ReactNode;
}) {
  const add = (box: HTMLInputElement) => {
    const added = itemsToAdd(propertyKey, box.value, items);
    box.value = '';
    if (added.length) onCommit([...items, ...added]);
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const box = event.currentTarget;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      add(box);
    } else if (event.key === 'Escape' && box.value) {
      event.stopPropagation();
      box.value = '';
    } else if (event.key === 'Backspace' && !box.value && items.length) {
      onCommit(items.slice(0, -1));
    }
  };

  return (
    <>
      {items.map((item, at) => (
        <span key={`${item}:${at}`} className={isTagKey(propertyKey) ? own.chipBare : own.chip}>
          {renderItem(item)}
          <button
            type="button"
            className={own.chipRemove}
            aria-label={`Remove ${item} from ${label}`}
            onClick={() => onCommit(items.filter((_, index) => index !== at))}
          >
            <X size={11} aria-hidden />
          </button>
        </span>
      ))}
      <input
        className={own.listBox}
        type="text"
        placeholder={items.length ? 'Add' : 'Empty'}
        aria-label={`Add to ${label}`}
        onBlur={(event) => add(event.currentTarget)}
        onKeyDown={keyDown}
      />
    </>
  );
}
