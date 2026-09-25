import { create } from 'zustand';

/** Overlay panels opened from the menu bar; only one is open at a time. */
export type Panel = 'control' | 'notifications' | 'search' | 'launcher';

interface PanelsState {
  open: Panel | null;
  toggle: (panel: Panel) => void;
  show: (panel: Panel) => void;
  close: () => void;
}

export const usePanels = create<PanelsState>()((set) => ({
  open: null,
  toggle: (panel) => set((s) => ({ open: s.open === panel ? null : panel })),
  show: (panel) => set({ open: panel }),
  close: () => set({ open: null }),
}));
