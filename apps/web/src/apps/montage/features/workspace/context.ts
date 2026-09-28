/** What the dock hands down to its frames and dividers. */
import { createContext, useContext, type ReactNode } from 'react';

import type { PanelId } from '../../shared/panels';
import type { LayoutNode } from './layout';

export interface DockProps {
  layout: LayoutNode;
  onChange: (layout: LayoutNode) => void;
  renderPanel: (panel: PanelId) => ReactNode;
  /** The panel that has keyboard focus, outlined. */
  focused: PanelId | null;
  onFocus: (panel: PanelId) => void;
  /** The frame filling the dock, if any. */
  maximized: string | null;
  onMaximize: (frameId: string | null) => void;
}

export interface DockApi extends DockProps {
  startTabDrag: (event: React.PointerEvent, panel: PanelId) => void;
}

export const DockContext = createContext<DockApi | null>(null);

export function useDock(): DockApi {
  const api = useContext(DockContext);
  if (!api) throw new Error('useDock() must be used inside a Dock');
  return api;
}
