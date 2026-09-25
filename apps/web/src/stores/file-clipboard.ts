import { create } from 'zustand';

/** Files copied or cut in one Files window, pasted in any other. */
export const useFileClipboard = create<{
  paths: string[];
  mode: 'copy' | 'cut';
  set: (paths: string[], mode: 'copy' | 'cut') => void;
  clear: () => void;
}>()((set) => ({
  paths: [],
  mode: 'copy',
  set: (paths, mode) => set({ paths, mode }),
  clear: () => set({ paths: [] }),
}));
