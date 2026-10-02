import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { Popover } from '@/components/office/Popover';

import type { TotalsFunction } from '../../shared/model/table';

import { PendingLabel } from './PendingLabel';
import { TOTALS_MENU, type SubtotalFunction } from './totals';
import styles from './TotalRowMenu.module.css';
import { usePending } from './usePending';

/**
 * The drop-down on a total row cell: None, Average, Count, Count Numbers,
 * Max, Min, Sum, StdDev, Var and More Functions…, the cell's function
 * ticked. A pick goes to `onPick` (as `setTotalsFunction`), with a spinner
 * on it while it works; the menu closes once it's done.
 */
export function TotalRowMenu({
  anchor,
  current,
  onPick,
  onMoreFunctions,
  onClose,
}: {
  /** The total row cell's drop-down button. */
  anchor: HTMLElement;
  current: TotalsFunction | undefined;
  onPick: (fn: SubtotalFunction | null) => void | Promise<void>;
  /** Opens Insert Function for the cell. */
  onMoreFunctions: () => void;
  onClose: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string>();
  const { busy, showing, run } = usePending();

  useEffect(() => {
    const menu = list.current;
    (
      menu?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      menu?.querySelector<HTMLElement>('button')
    )?.focus();
  }, []);

  const pick = (fn: SubtotalFunction | null, label: string) => {
    if (busy) return;
    setPicked(label);
    run(() => onPick(fn), onClose);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const items = [...(list.current?.querySelectorAll<HTMLElement>('button') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + step + items.length) % items.length]?.focus();
  };

  return (
    <Popover anchor={anchor} onClose={onClose} label="Total Row">
      <div
        ref={list}
        className={styles.menu}
        role="menu"
        aria-label="Total Row"
        aria-busy={busy || undefined}
        onKeyDown={onKeyDown}
      >
        {TOTALS_MENU.map(({ fn, label }) => (
          <button
            key={label}
            type="button"
            role="menuitemradio"
            className={styles.item}
            aria-checked={(fn ?? undefined) === current}
            disabled={busy && picked !== label}
            onClick={() => pick(fn, label)}
          >
            <PendingLabel pending={showing && picked === label}>{label}</PendingLabel>
          </button>
        ))}
        <button
          type="button"
          role="menuitem"
          className={styles.item}
          disabled={busy}
          onClick={() => {
            onClose();
            onMoreFunctions();
          }}
        >
          More Functions…
        </button>
      </div>
    </Popover>
  );
}
