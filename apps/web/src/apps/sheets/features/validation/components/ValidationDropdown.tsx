import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { Popover } from '@/components/office/Popover';

import styles from './Validation.module.css';

/**
 * A List cell's drop-down: the rule's items under the cell's arrow button,
 * eight rows tall before it scrolls, with the cell's value picked when it's
 * one of them. Arrow keys, Home and End move, Enter or a click picks, and
 * Escape or a press elsewhere closes it.
 */
export function ValidationDropdown({
  anchor,
  items,
  value,
  minWidth,
  onPick,
  onClose,
}: {
  /** The arrow button beside the cell. */
  anchor: HTMLElement;
  items: readonly string[];
  /** The cell's value as text. */
  value?: string;
  /** The cell's width: the list is never narrower. */
  minWidth?: number;
  onPick: (item: string) => void;
  onClose: () => void;
}) {
  const [active, setActive] = useState(() =>
    Math.max(0, value === undefined ? 0 : items.indexOf(value)),
  );
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  useEffect(() => {
    list.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const move = (to: number) => setActive(Math.min(items.length - 1, Math.max(0, to)));
  const onKeyDown = (event: KeyboardEvent) => {
    const page = 7;
    const keys: Record<string, () => void> = {
      ArrowDown: () => move(active + 1),
      ArrowUp: () => move(active - 1),
      PageDown: () => move(active + page),
      PageUp: () => move(active - page),
      Home: () => move(0),
      End: () => move(items.length - 1),
      Enter: () => {
        const item = items[active];
        if (item !== undefined) onPick(item);
      },
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  return (
    <Popover anchor={anchor} onClose={onClose} label="List">
      <ul
        ref={list}
        className={styles.list}
        role="listbox"
        aria-label="List"
        aria-activedescendant={items.length ? `${id}-${String(active)}` : undefined}
        tabIndex={0}
        style={{ minWidth }}
        onKeyDown={onKeyDown}
      >
        {items.map((item, i) => (
          <li
            // Items may repeat, so their place is their key.
            key={i}
            id={`${id}-${String(i)}`}
            className={styles.item}
            role="option"
            aria-selected={i === active}
            onPointerEnter={() => setActive(i)}
            onClick={() => onPick(item)}
          >
            {item || ' '}
          </li>
        ))}
      </ul>
    </Popover>
  );
}
