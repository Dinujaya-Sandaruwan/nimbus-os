import { create } from 'zustand';

/** Overlay panels opened from the menu bar; only one is open at a time. */
export type Panel = 'control' | 'notifications' | 'search' | 'launcher';

interface PanelsState {
  open: Panel | null;
  /** Whether the virtual machine has network access (shown in the menu bar). */
  networkOnline: boolean;
  toggle: (panel: Panel) => void;
  show: (panel: Panel) => void;
  close: () => void;
  setNetworkOnline: (online: boolean) => void;
}

export const usePanels = create<PanelsState>()((set) => ({
  open: null,
  networkOnline: false,
  toggle: (panel) => set((s) => ({ open: s.open === panel ? null : panel })),
  show: (panel) => set({ open: panel }),
  close: () => set({ open: null }),
  setNetworkOnline: (networkOnline) => set({ networkOnline }),
}));
