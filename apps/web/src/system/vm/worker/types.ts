/** Messages exchanged between the UI thread and the emulator worker. */
import type { Credentials, FileEntry } from './fs-bridge';
import type { FsChanges } from './fs-watch';

export type { Credentials, FileEntry, FsChanges };

export type BootMode = 'snapshot' | 'resume' | 'cold';

export interface BootOptions {
  /** Absolute URL of the directory holding manifest.json. */
  imagesUrl: string;
  /** URL of v86.wasm. */
  wasmUrl: string;
  /** Resume the machine saved in browser storage, when one is compatible. */
  resume?: boolean;
  /** Network relay endpoints; without them the machine has no network. */
  network?: { wisp: string; dns: string } | null;
}

/** State of the link to the network relay. */
export type NetworkState = 'disabled' | 'connecting' | 'online' | 'offline';

export interface BootProgress {
  mode: BootMode;
  stage: 'download' | 'restore' | 'kernel' | 'userspace';
  /** Fraction of the current stage, between 0 and 1. */
  fraction: number;
  message: string;
}

export interface WorkerEvents {
  progress: BootProgress;
  /** Lines printed on the guest's first serial port (kernel and boot log). */
  console: string[];
  /** Raw protocol lines printed by nimbus-agent. */
  agent: string[];
  /** The machine is running; for snapshot boots the agent is already up. */
  started: {
    mode: BootMode;
    memorySize: number;
    user: string;
    alpine: string;
    /** Build time of the deployed Linux image. */
    image: string;
    /** The machine was resumed and runs a system older than `image`. */
    outdated: boolean;
  };
  fatal: string;
  /** Files and folders that changed, from the guest or the desktop. */
  fs: FsChanges;
  network: NetworkState;
}

export interface SavedStateInfo {
  savedAt: number;
  size: number;
  rawSize: number;
  backend: 'opfs' | 'idb';
}

export interface WorkerApi {
  boot(options: BootOptions): Promise<void>;
  sendAgent(lines: string[]): void;
  saveState(): Promise<ArrayBuffer>;
  /** Saves the running machine to browser storage. */
  persistState(): Promise<SavedStateInfo>;
  savedStateInfo(): Promise<SavedStateInfo | null>;
  clearSavedState(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;

  fsStat(path: string): FileEntry | null;
  fsList(path: string, who: Credentials): FileEntry[];
  fsRead(
    path: string,
    who: Credentials,
    range?: { offset: number; length: number },
  ): Promise<Uint8Array<ArrayBuffer>>;
  fsWrite(path: string, data: Uint8Array, who: Credentials): Promise<FileEntry>;
  fsMkdir(path: string, who: Credentials): FileEntry;
  fsRename(from: string, to: string, who: Credentials): Promise<FileEntry>;
  fsCopy(from: string, to: string, who: Credentials): Promise<FileEntry>;
  fsRemove(path: string, who: Credentials): Promise<void>;
  fsChmod(path: string, mode: number, who: Credentials): FileEntry;
  fsSearch(query: string, roots: string[], limit: number): FileEntry[];
  fsUsage(): number;
}
