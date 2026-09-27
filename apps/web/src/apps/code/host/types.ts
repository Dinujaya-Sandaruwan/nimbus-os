/**
 * What the Code app's workbench, running in an iframe, uses from the
 * desktop around it. The desktop owns the machine and its services, so the
 * workbench reaches them through this object instead of importing its own
 * copies. Only types live here: both sides import it.
 */
import type { FileEntry, FsChanges } from '@/system/fs';
import type { ProcessSession, PtySession } from '@/system/vm/agent';

export interface CodeHostFs {
  stat(path: string): Promise<FileEntry | null>;
  list(path: string): Promise<FileEntry[]>;
  read(path: string): Promise<Uint8Array>;
  write(path: string, data: Uint8Array): Promise<unknown>;
  mkdir(path: string): Promise<unknown>;
  rename(from: string, to: string): Promise<unknown>;
  copy(from: string, to: string): Promise<unknown>;
  remove(path: string): Promise<unknown>;
  /** Moves items to the desktop's Trash. */
  trash(paths: string[]): Promise<unknown>;
  /** Listens for changes anywhere; returns a function that stops it. */
  watch(listener: (changes: FsChanges) => void): () => void;
}

export interface CodeHost {
  fs: CodeHostFs;
  /** The signed-in user, for permission checks. */
  who(): { uid: number; gids: number[]; home: string };
  /** Opens a new Code window, on a folder or file if given. */
  openWindow(path?: string): void;
  /** Starts the user's login shell in a new pseudo-terminal. */
  openPty(options: { cols: number; rows: number; cwd?: string }): PtySession;
  /** Runs a command as the user, without a terminal; its standard error is discarded. */
  spawn(command: string, options?: { cwd?: string }): ProcessSession;
  /** Whether the desktop is in dark mode. */
  isDark(): boolean;
  /** Calls `listener` when the desktop may have switched between light and dark; returns a function that stops it. */
  onAppearanceChange(listener: () => void): () => void;
}

/** What a Code window's workbench offers the window around it. */
export interface CodeWorkbench {
  /** Editors with unsaved changes. */
  dirtyCount(): number;
  /** Saves everything; true if nothing is left unsaved. */
  saveAll(): Promise<boolean>;
}

declare global {
  interface Window {
    /** Set by the desktop for Code windows' workbenches. */
    nimbusCodeHost?: CodeHost;
    /** Set by a workbench, once it is running, for its window. */
    nimbusCode?: CodeWorkbench;
  }
}
