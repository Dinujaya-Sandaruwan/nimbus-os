/**
 * The workspace in use and how each one is arranged. Changes to a
 * workspace are kept until it's reset, and shared by every Montage window.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

import type { LayoutNode } from './layout';
import { presetLayout, type WorkspaceId } from './presets';

export interface WorkspaceState {
  workspace: WorkspaceId;
  /** Arrangements the user has changed; the rest use their preset. */
  layouts: Partial<Record<WorkspaceId, LayoutNode>>;
  setWorkspace: (workspace: WorkspaceId) => void;
  setLayout: (layout: LayoutNode) => void;
  /** Puts the current workspace back as it ships. */
  reset: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      workspace: 'editing',
      layouts: {},
      setWorkspace: (workspace) => {
        set({ workspace });
      },
      setLayout: (layout) => {
        set((state) => ({ layouts: { ...state.layouts, [state.workspace]: layout } }));
      },
      reset: () => {
        set((state) => {
          const { [state.workspace]: _changed, ...layouts } = state.layouts;
          return { layouts };
        });
      },
    }),
    {
      name: 'nimbus.montage.workspaces',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ workspace, layouts }) => ({ workspace, layouts }),
    },
  ),
);

const presets = new Map<WorkspaceId, LayoutNode>();

/** The current arrangement of a workspace. */
export function layoutOf(state: Pick<WorkspaceState, 'layouts'>, id: WorkspaceId): LayoutNode {
  const changed = state.layouts[id];
  if (changed) return changed;
  let preset = presets.get(id);
  if (!preset) {
    preset = presetLayout(id);
    presets.set(id, preset);
  }
  return preset;
}
