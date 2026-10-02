import { useCallback, type ComponentType } from 'react';

import { useSheets, useSheetsStore } from '../shared/store/store';

/**
 * Every task pane a feature can show, by the name it shows it with
 * through `store.showPane(name)` or `store.togglePane(name)`.
 */
const PANES: Record<string, ComponentType<{ onClose: () => void }>> = {};

/** Docks the task pane the store names at the window's right. */
export function PaneHost() {
  const store = useSheetsStore();
  const name = useSheets((state) => state.pane);
  const close = useCallback(() => {
    store.getState().set({ pane: null });
    store.getState().focus();
  }, [store]);
  const Shown = name ? PANES[name] : undefined;
  return Shown ? <Shown key={name} onClose={close} /> : null;
}
