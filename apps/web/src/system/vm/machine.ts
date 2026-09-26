/**
 * The Linux virtual machine as seen by the desktop. A single instance owns
 * the emulator worker and exposes boot progress, the console log and the
 * agent client used by apps.
 */
import wasmUrl from 'v86/build/v86.wasm?url';

import { Emitter } from '@/lib/emitter';
import { createRpcClient, type RpcClient } from '@/lib/rpc';

import { AgentClient, type AgentInfo } from './agent';
import type {
  BootMode,
  BootOptions,
  BootProgress,
  DisplayInput,
  DisplayState,
  FsChanges,
  NetworkState,
  SavedStateInfo,
  SurfaceRect,
  WorkerApi,
  WorkerEvents,
} from './worker/types';

export type MachineStatus = 'off' | 'booting' | 'running' | 'error';

export interface MachineInfo {
  mode: BootMode;
  user: string;
  alpine: string;
  kernel: string;
  memorySize: number;
  /** Build time of the deployed Linux image. */
  image: string;
  /** The machine was resumed and runs a system older than the deployed image. */
  outdated: boolean;
}

interface MachineEvents {
  status: MachineStatus;
  /** Files and folders that changed in the guest filesystem. */
  fs: FsChanges;
  /** Overall boot progress between 0 and 1 with a human readable message. */
  progress: { value: number; message: string };
  console: string[];
  error: string;
  /** Connection to the network relay. */
  network: NetworkState;
  /** The emulated screen changed mode or size, or the guest's pointer mode. */
  display: DisplayState;
}

const CONSOLE_LIMIT = 1000;

/** Maps a stage-local fraction onto the overall progress bar. */
export function overallProgress(progress: BootProgress): number {
  const { mode, stage, fraction } = progress;
  if (mode === 'cold') {
    if (stage === 'download') return 0.25 * fraction;
    return 0.25 + 0.7 * fraction;
  }
  if (stage === 'download') return 0.85 * fraction;
  return 0.92;
}

export class Machine {
  readonly events = new Emitter<MachineEvents>();
  readonly agent: AgentClient;
  private rpc: RpcClient<WorkerApi, WorkerEvents> | null = null;
  private worker: Worker | null = null;
  private consoleLines: string[] = [];
  private _status: MachineStatus = 'off';
  private _info: MachineInfo | null = null;
  private _network: NetworkState = 'disabled';
  private _display: DisplayState | null = null;

  constructor() {
    this.agent = new AgentClient((lines) => {
      void this.rpc?.call('sendAgent', lines);
    });
  }

  get status(): MachineStatus {
    return this._status;
  }

  get info(): MachineInfo | null {
    return this._info;
  }

  get network(): NetworkState {
    return this._network;
  }

  /** The emulated screen, once the machine has started. */
  get display(): DisplayState | null {
    return this._display;
  }

  get console(): readonly string[] {
    return this.consoleLines;
  }

  async boot(options: { resume?: boolean; network?: BootOptions['network'] } = {}) {
    if (this._status === 'booting' || this._status === 'running') return;
    this.setStatus('booting');

    const worker = new Worker(new URL('./worker/vm.worker.ts', import.meta.url), {
      type: 'module',
      name: 'nimbus-vm',
    });
    this.worker = worker;
    const rpc = createRpcClient<WorkerApi, WorkerEvents>(worker);
    this.rpc = rpc;

    rpc.on('progress', (progress) => {
      this.events.emit('progress', { value: overallProgress(progress), message: progress.message });
    });
    rpc.on('console', (lines) => {
      this.consoleLines.push(...lines);
      if (this.consoleLines.length > CONSOLE_LIMIT) {
        this.consoleLines.splice(0, this.consoleLines.length - CONSOLE_LIMIT);
      }
      this.events.emit('console', lines);
    });
    rpc.on('agent', (lines) => {
      this.agent.handleLines(lines);
    });
    rpc.on('fs', (changes) => {
      this.events.emit('fs', changes);
    });
    rpc.on('network', (state) => {
      this._network = state;
      this.events.emit('network', state);
    });
    rpc.on('display', (state) => {
      this._display = state;
      this.events.emit('display', state);
    });
    rpc.on('fatal', (message) => {
      this.fail(message);
    });
    worker.addEventListener('error', (event) => {
      this.fail(event.message || 'The virtual machine worker failed to start');
    });

    const started = new Promise<WorkerEvents['started']>((resolve) => rpc.on('started', resolve));

    try {
      await rpc.call('boot', {
        imagesUrl: new URL(`${import.meta.env.BASE_URL}images/`, window.location.href).href,
        wasmUrl: new URL(wasmUrl, window.location.href).href,
        resume: options.resume ?? false,
        network: options.network ?? null,
      });
      const details = await started;
      // A cold boot needs ~20s before the agent answers; snapshots are instant.
      const attempts = details.mode === 'cold' ? 240 : 40;
      this.events.emit('progress', { value: 0.96, message: 'Connecting to Linux' });
      const agent: AgentInfo = await this.agent.connect({ attempts, interval: 500 });
      this._info = {
        mode: details.mode,
        user: details.user,
        alpine: details.alpine,
        kernel: agent.kernel,
        memorySize: details.memorySize,
        image: details.image,
        outdated: details.outdated,
      };
      this.events.emit('progress', { value: 1, message: 'Ready' });
      this.setStatus('running');
    } catch (error) {
      this.fail(error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  /** Calls into the emulator worker; used by the filesystem client. */
  call<K extends keyof WorkerApi>(
    method: K,
    ...args: Parameters<WorkerApi[K]>
  ): Promise<Awaited<ReturnType<WorkerApi[K]>>> {
    if (!this.rpc) return Promise.reject(new Error('The machine is not running'));
    return this.rpc.call(method, ...args);
  }

  /** Like call(), transferring the given buffers instead of copying them. */
  callWithTransfer<K extends keyof WorkerApi>(
    method: K,
    transfer: Transferable[],
    ...args: Parameters<WorkerApi[K]>
  ): Promise<Awaited<ReturnType<WorkerApi[K]>>> {
    if (!this.rpc) return Promise.reject(new Error('The machine is not running'));
    return this.rpc.callWithTransfer(method, transfer, ...args);
  }

  /** Captures the complete machine state (memory, devices, changed files). */
  async saveState(): Promise<ArrayBuffer> {
    if (!this.rpc || this._status !== 'running') throw new Error('The machine is not running');
    return this.rpc.call('saveState');
  }

  /** Saves the running machine to browser storage for the next visit. */
  async persist(): Promise<SavedStateInfo> {
    if (!this.rpc || this._status !== 'running') throw new Error('The machine is not running');
    return this.rpc.call('persistState');
  }

  /** Describes the saved machine, if any. Works whether or not it runs. */
  async savedState(): Promise<SavedStateInfo | null> {
    return this.withRpc((rpc) => rpc.call('savedStateInfo'));
  }

  /** Forgets the saved machine; the next boot starts from a fresh image. */
  async clearSavedState(): Promise<void> {
    await this.withRpc((rpc) => rpc.call('clearSavedState'));
  }

  async pause(): Promise<void> {
    await this.rpc?.call('pause');
  }

  async resume(): Promise<void> {
    await this.rpc?.call('resume');
  }

  /**
   * Draws the emulated screen into the canvas, which moves to the worker
   * (see transferControlToOffscreen). One canvas at a time.
   */
  async attachDisplay(canvas: OffscreenCanvas): Promise<DisplayState> {
    const state = await this.callWithTransfer('displayAttach', [canvas], canvas);
    this._display = state;
    this.events.emit('display', state);
    return state;
  }

  detachDisplay(): void {
    void this.rpc?.call('displayDetach');
  }

  /** Types on the emulated PS/2 keyboard (set-1 scancodes). */
  sendKeys(codes: number[]): void {
    void this.rpc?.call('displayKeys', codes);
  }

  sendPointer(input: DisplayInput): void {
    void this.rpc?.call('displayPointer', input);
  }

  /**
   * Shows a rectangle of the emulated screen in the canvas, which moves to
   * the worker (see transferControlToOffscreen), until detachSurface().
   */
  async attachSurface(id: number, canvas: OffscreenCanvas, rect: SurfaceRect): Promise<void> {
    await this.callWithTransfer('surfaceAttach', [canvas], id, canvas, rect);
  }

  moveSurface(id: number, rect: SurfaceRect): void {
    void this.rpc?.call('surfaceMove', id, rect);
  }

  /** A frozen surface keeps its picture until it is unfrozen. */
  freezeSurface(id: number, frozen: boolean): void {
    void this.rpc?.call('surfaceFreeze', id, frozen);
  }

  detachSurface(id: number): void {
    void this.rpc?.call('surfaceDetach', id);
  }

  /** Stops the emulator and frees its memory. */
  shutdown(): void {
    this.rpc?.dispose();
    this.worker?.terminate();
    this.rpc = null;
    this.worker = null;
    this._display = null;
    this.setStatus('off');
  }

  /** Runs a storage call, spawning a short-lived worker if none runs. */
  private async withRpc<T>(fn: (rpc: RpcClient<WorkerApi, WorkerEvents>) => Promise<T>) {
    if (this.rpc) return fn(this.rpc);
    const worker = new Worker(new URL('./worker/vm.worker.ts', import.meta.url), {
      type: 'module',
      name: 'nimbus-vm-storage',
    });
    const rpc = createRpcClient<WorkerApi, WorkerEvents>(worker);
    try {
      return await fn(rpc);
    } finally {
      rpc.dispose();
      worker.terminate();
    }
  }

  private fail(message: string) {
    if (this._status === 'error') return;
    this.events.emit('error', message);
    this.setStatus('error');
  }

  private setStatus(status: MachineStatus) {
    this._status = status;
    this.events.emit('status', status);
  }
}

export const machine = new Machine();
