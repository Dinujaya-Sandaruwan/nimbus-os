/** Messages exchanged between the UI thread and the emulator worker. */

export type BootMode = 'snapshot' | 'resume' | 'cold';

export interface BootOptions {
  /** Absolute URL of the directory holding manifest.json. */
  imagesUrl: string;
  /** URL of v86.wasm. */
  wasmUrl: string;
  /** A previously saved machine state to resume from, if any. */
  savedState?: ArrayBuffer | null;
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

export interface WorkerApi {
  boot(options: BootOptions): Promise<void>;
  sendAgent(lines: string[]): void;
  saveState(): Promise<ArrayBuffer>;
  pause(): Promise<void>;
  resume(): Promise<void>;
}
