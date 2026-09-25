import { create } from 'zustand';

import type { SnapZone } from './geometry';

/** The snap zone under a dragged window, shown as a translucent outline. */
export const useSnapPreview = create<{ zone: SnapZone; show: (zone: SnapZone) => void }>()(
  (set, get) => ({
    zone: null,
    show: (zone) => {
      if (get().zone !== zone) set({ zone });
    },
  }),
);
