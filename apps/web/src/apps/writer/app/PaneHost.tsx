import { useCallback, type ComponentType } from 'react';

import { useWriter, useWriterStore } from '../shared/editor/store';

/** Every task pane a feature can show, by the name it toggles it with. */
const PANES: Record<string, ComponentType<{ onClose: () => void }>> = {};

/** Docks the task pane the store names at the window's right. */
export function PaneHost() {
  const store = useWriterStore();
  const name = useWriter((state) => state.pane);
  const close = useCallback(() => {
    const { set, view } = store.getState();
    set({ pane: null });
    view?.focus();
  }, [store]);
  const Shown = name ? PANES[name] : undefined;
  return Shown ? <Shown key={name} onClose={close} /> : null;
}
