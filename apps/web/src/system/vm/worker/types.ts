/** Messages exchanged between the UI thread and the emulator worker. */

export type BootMode = 'snapshot' | 'resume' | 'cold';

export interface BootOptions {
  /** Absolute URL of the directory holding manifest.json. */
  imagesUrl: string;
  /** URL of v86.wasm. */
  wasmUrl: string;
  /** Resume the machine saved in browser storage, when one is compatible. */
  resume?: boolean;
  /** Wisp relay URL for networking, if configured. */
  relayUrl?: string | null;
}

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
  started: { mode: BootMode; memorySize: number; user: string; alpine: string };
  fatal: string;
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
}
