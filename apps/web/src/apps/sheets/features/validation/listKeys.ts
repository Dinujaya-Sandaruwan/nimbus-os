import type { SheetsStore } from '../../shared/store/store';

/** Opens the active cell's List drop-down, while its arrow shows. */
export const listOpeners = new WeakMap<SheetsStore, () => void>();

/** Alt+Down on a List cell opens its drop-down, as in Excel. */
export function listKeyDown(
  store: SheetsStore,
  event: { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean },
): boolean {
  if (event.key !== 'ArrowDown' || !event.altKey) return false;
  if (event.ctrlKey || event.metaKey || event.shiftKey || store.getState().edit) return false;
  const open = listOpeners.get(store);
  if (!open) return false;
  open();
  return true;
}
