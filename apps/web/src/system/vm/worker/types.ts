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

/** The emulated screen as the Display app needs to know it. */
export interface DisplayState {
  /** A graphics mode is set (X is running); otherwise the screen is text or blank. */
  graphical: boolean;
  width: number;
  height: number;
  /** The guest reads absolute pointer positions (X's vmmouse driver). */
  absolute: boolean;
  /** Bytes of video memory, which bounds the screen size (0 when unknown). */
  memory: number;
}

/** A rectangle of the screen, in screen pixels. */
export interface SurfaceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Pointer input for the emulated mouse, in screen pixels. */
export interface DisplayInput {
  /** Absolute position, used while the guest reads absolute positions. */
  x?: number;
  y?: number;
  /** Relative movement; y grows downwards. */
  dx?: number;
  dy?: number;
  /** Left, middle and right button. */
  buttons?: [boolean, boolean, boolean];
  /** Wheel steps; positive scrolls down. */
  wheel?: number;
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
  display: DisplayState;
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
  /**
   * Adds the deployment's projects under the home folder, unless the given
   * version is what's there. Resolves to the version now there, or null when
   * nothing changed.
   */
  installProjects(installed: string, home: string): Promise<string | null>;
  /** The same for the owner's books, in a deployment that has them. */
  installBooks(installed: string, home: string): Promise<string | null>;
  installDocuments(installed: string, home: string): Promise<string | null>;
  installVideos(installed: string, home: string): Promise<string | null>;
  installMusic(installed: string, home: string): Promise<string | null>;
  /**
   * Adds what a newer image has and a machine created from an older one lacks,
   * unless the given image is what it last did this for. Resolves to the image
   * it did this for, or null when nothing changed.
   */
  addSystemFiles(installed: string): Promise<string | null>;

  displayState(): DisplayState;
  displayKeys(codes: number[]): void;
  displayPointer(input: DisplayInput): void;
  /** Shows a rectangle of the screen in the canvas until surfaceDetach() (see Surfaces). */
  surfaceAttach(id: number, canvas: OffscreenCanvas, rect: SurfaceRect): void;
  surfaceMove(id: number, rect: SurfaceRect): void;
  surfaceFreeze(id: number, frozen: boolean): void;
  surfaceDetach(id: number): void;

  fsStat(path: string): FileEntry | null;
  fsList(path: string, who: Credentials): FileEntry[];
  fsRead(
    path: string,
    who: Credentials,
    range?: { offset: number; length: number },
  ): Promise<Uint8Array<ArrayBuffer>>;
  /** Where a browser can play a film stored in pieces; null for any other file. */
  fsStreamUrl(path: string, who: Credentials): string | null;
  fsWrite(path: string, data: Uint8Array, who: Credentials): Promise<FileEntry>;
  fsMkdir(path: string, who: Credentials): FileEntry;
  fsRename(from: string, to: string, who: Credentials): Promise<FileEntry>;
  fsCopy(from: string, to: string, who: Credentials): Promise<FileEntry>;
  fsRemove(path: string, who: Credentials): Promise<void>;
  fsChmod(path: string, mode: number, who: Credentials): FileEntry;
  fsSearch(query: string, roots: string[], limit: number, who: Credentials): FileEntry[];
  fsUsage(): number;
}
