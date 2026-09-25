import { create } from 'zustand';

interface OverviewState {
  open: boolean;
  hoveredId: string | null;
  toggle: () => void;
  close: () => void;
  setHovered: (id: string | null) => void;
}

export const useOverview = create<OverviewState>()((set) => ({
  open: false,
  hoveredId: null,
  toggle: () => set((s) => ({ open: !s.open, hoveredId: null })),
  close: () => set({ open: false, hoveredId: null }),
  setHovered: (hoveredId) => set({ hoveredId }),
}));
