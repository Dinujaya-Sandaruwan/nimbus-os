import type { NoteFacts } from './markdown/facts';

/** What the vault needs from the filesystem; tests hand in a fake. */
export interface IoEntry {
  id: number;
  name: string;
  path: string;
  type: 'file' | 'directory' | 'symlink' | 'other';
  size: number;
  mtime: number;
  targetType?: 'file' | 'directory' | 'symlink' | 'other' | null;
}

export interface IoChanges {
  dirs: string[];
  files: number[];
}

export interface VaultIo {
  stat(path: string): Promise<IoEntry | null>;
  list(path: string): Promise<IoEntry[]>;
  read(path: string): Promise<Uint8Array>;
  /** An address to play a file from without reading it, if it's kept outside memory. */
  streamUrl?(path: string): Promise<string | null>;
  write(path: string, data: string): Promise<unknown>;
  onChange(listener: (changes: IoChanges) => void): () => void;
}

export interface VaultFile {
  /** Path from the vault's root, which is how the vault refers to everything. */
  rel: string;
  name: string;
  id: number;
  size: number;
  mtime: number;
  isNote: boolean;
}

export type IndexStatus = 'checking' | 'missing' | 'crawling' | 'ready' | 'error';

export interface IndexProgress {
  read: number;
  total: number;
  failed: number;
}

export interface IndexSnapshot {
  root: string;
  status: IndexStatus;
  error: string | null;
  /** Whether the folder holds a .obsidian folder, once that's known. */
  isVault: boolean;
  /** Whether every folder has been listed, so a name not found really isn't there. */
  listed: boolean;
  /** Every folder's path from the root; '' is the root. */
  folders: ReadonlySet<string>;
  files: ReadonlyMap<string, VaultFile>;
  facts: ReadonlyMap<string, NoteFacts>;
  /** Notes read so far, of how many. Read-only numbers for showing. */
  progress: IndexProgress;
  /** Goes up when files or folders come or go. */
  filesVersion: number;
  /** Goes up when what's known about the notes changes. */
  notesVersion: number;
}

/** Somewhere to land in a note after opening it. */
export interface NoteTarget {
  line?: number;
  heading?: string;
  block?: string;
  /** Words on the line asked for, for the view to show which ones were meant. */
  find?: string;
}

export interface OpenOptions extends NoteTarget {
  newTab?: boolean;
}

/** What panels ask of the workspace, so they needn't know about each other. */
export interface VaultNavigator {
  /** Opens a note or other file by its path from the root. */
  open(rel: string, options?: OpenOptions): Promise<void>;
  /** Follows a link as written in a note; a link to nothing yet creates the note. */
  follow(target: string, from: string, options?: OpenOptions): Promise<void>;
  /** Runs a search, as a tag click does. */
  search(query: string): void;
}
