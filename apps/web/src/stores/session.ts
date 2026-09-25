import { create } from 'zustand';

/**
 * Where the user is in the life cycle of a session:
 * boot → login → desktop, with lock / shutdown / restart branching off.
 */
export type SessionPhase = 'boot' | 'login' | 'desktop' | 'locked' | 'shutdown';

interface SessionState {
  phase: SessionPhase;
  /** Linux login name of the signed-in (or last) user. */
  user: string;
  /** Name shown on the login screen. */
  displayName: string;
  bootProgress: number;
  bootMessage: string;
  bootError: string | null;
  setPhase: (phase: SessionPhase) => void;
  setUser: (user: string, displayName: string) => void;
  setBootProgress: (progress: number, message: string) => void;
  setBootError: (error: string | null) => void;
}

export const useSessionStore = create<SessionState>()((set) => ({
  phase: 'boot',
  user: 'user',
  displayName: 'Nimbus User',
  bootProgress: 0,
  bootMessage: 'Starting',
  bootError: null,
  setPhase: (phase) => set({ phase }),
  setUser: (user, displayName) => set({ user, displayName }),
  setBootProgress: (bootProgress, bootMessage) => set({ bootProgress, bootMessage }),
  setBootError: (bootError) => set({ bootError }),
}));
