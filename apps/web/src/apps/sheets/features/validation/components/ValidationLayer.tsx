import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { GridGeometry } from '../../../shared/grid/contracts';
import { cellName, cellRange } from '../../../shared/model/address';
import { activeSheetOf, useSheets, useSheetsStore } from '../../../shared/store/store';
import { validationContext } from '../entryCheck';
import { inputMessageFor } from '../logic/alerts';
import { listItems, ruleAt, valueText } from '../logic/check';
import { listOpeners } from '../listKeys';

import { InputMessageTip } from './InputMessageTip';
import styles from './Validation.module.css';
import { ValidationDropdown } from './ValidationDropdown';

/**
 * What Data Validation draws over the grid at the active cell: its rule's
 * input message, and a List rule's arrow and drop-down. Hidden while the
 * cell is scrolled out of sight.
 */
export function ValidationLayer({ geometry }: { geometry: GridGeometry }) {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  const active = useSheets((state) => state.selection.active);
  const editing = useSheets((state) => state.edit !== null);
  // The sheet object stays the same when its rules change; the revision says they may have.
  useSheets((state) => state.revision);
  const [arrow, setArrow] = useState<HTMLButtonElement | null>(null);
  // The cell the list is open for: moving to another closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const here = `${String(sheet.id)}!${cellName(active.row, active.col)}`;
  const open = openAt === here;
  const setOpen = (value: boolean) => setOpenAt(value ? here : null);
  const rule = ruleAt(sheet.validations, active.row, active.col);
  const list = rule?.type === 'list' && rule.inCellDropdown && !editing;

  // Alt+Down in the grid opens the list, as the arrow does.
  useEffect(() => {
    if (!list) return;
    listOpeners.set(store, () => setOpenAt(here));
    return () => {
      listOpeners.delete(store);
    };
  }, [store, list, here]);

  const cell = geometry.rect(cellRange(active.row, active.col));
  const { cells } = geometry;
  const shown =
    cell.left < cells.left + cells.width &&
    cell.top < cells.top + cells.height &&
    cell.left + cell.width > cells.left &&
    cell.top + cell.height > cells.top;
  if (!shown || !rule) return null;
  const message = inputMessageFor(rule);

  const items = () => {
    const at = { row: active.row, col: active.col };
    return listItems(rule, at, validationContext(store, sheet.id));
  };
  const pick = (item: string) => {
    setOpen(false);
    const { row, col } = active;
    store
      .getState()
      .transact(`Typing '${item}' in ${cellName(row, col)}`, (tx) =>
        tx.enter(sheet.id, row, col, item),
      );
    store.getState().focus();
  };
  const close = () => {
    setOpen(false);
    store.getState().focus();
  };
  const size = Math.min(16, cell.height);

  return (
    <>
      {message && (
        <InputMessageTip
          title={message.title}
          message={message.message}
          left={cell.left + cell.width / 2}
          top={cell.top + cell.height + 2}
        />
      )}
      {list && (
        <button
          ref={setArrow}
          type="button"
          className={styles.arrow}
          style={{
            left: cell.left + cell.width + 1,
            top: cell.top + cell.height - size,
            width: size,
            height: size,
          }}
          aria-label="Pick from the list"
          aria-haspopup="listbox"
          aria-expanded={open}
          tabIndex={-1}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown size={12} />
        </button>
      )}
      {list && open && arrow && (
        <ValidationDropdown
          anchor={arrow}
          items={items()}
          value={valueText(store.getState().engine.getValue(sheet.id, active.row, active.col))}
          minWidth={cell.width}
          onPick={pick}
          onClose={close}
        />
      )}
    </>
  );
}
