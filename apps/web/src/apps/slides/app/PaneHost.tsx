/** Shows the task pane the store names, down the window's right side. */
import type { ComponentType } from 'react';

import { FormatPane } from '../features/format/FormatPane';
import { useSlides, useSlidesApi } from '../shared/store/store';

const PANES: Record<string, ComponentType<{ onClose: () => void }>> = {
  format: FormatPane,
};

export function PaneHost() {
  const store = useSlidesApi();
  const name = useSlides((state) => state.pane);
  const Shown = name ? PANES[name] : undefined;
  return Shown ? <Shown key={name} onClose={() => store.getState().set({ pane: null })} /> : null;
}
