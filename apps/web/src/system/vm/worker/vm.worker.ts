/**
 * Hosts the v86 emulator off the UI thread so animations stay smooth while
 * Linux runs. The worker owns the machine; the UI talks to it through the
 * RPC API below and receives console, agent and progress events.
 */
import { V86 } from 'v86';

import { exposeRpc, transfer, type RpcPort } from '@/lib/rpc';

import { loadManifest, type ImageManifest } from '../manifest';

import { FsBridge, type Credentials } from './fs-bridge';
import { watchFilesystem } from './fs-watch';

import { Display } from './display';
import {
  clearState,
  readState,
  readStateMeta,
  savedMachineOptions,
  writeState,
  type SavedStateMeta,
} from './state-store';
import type {
  BootMode,
  BootOptions,
  BootProgress,
  DisplayInput,
  NetworkState,
  SavedStateInfo,
  SurfaceRect,
  WorkerApi,
  WorkerEvents,
} from './types';
import { ensureHomeFolder, fetchTree, installPack, mergeTree, systemFolders } from './merge-tree';
import type { V86Emulator } from './v86-internals';
import { streamVideos } from './stream-storage';
import { pendingRequests, whenRequestsAnswered } from './virtio-9p';

// The app is type-checked against the DOM library; the worker scope only
// needs the message port surface.
const scope = globalThis as unknown as RpcPort;

const emit = exposeRpc<WorkerEvents>(scope, {
  boot,
  sendAgent,
  saveState,
  persistState,
  savedStateInfo,
  clearSavedState,
  pause,
  resume,
  installProjects,
  installBooks,
  installDocuments,
  installVideos,
  installMusic,
  addSystemFiles,
  displayState: () => screen().current,
  displayKeys: (codes: number[]) => screen().keys(codes),
  displayPointer: (input: DisplayInput) => screen().pointer(input),
  surfaceAttach: (id: number, canvas: OffscreenCanvas, rect: SurfaceRect) =>
    screen().attachSurface(id, canvas, rect),
  surfaceMove: (id: number, rect: SurfaceRect) => display?.moveSurface(id, rect),
  surfaceFreeze: (id: number, frozen: boolean) => display?.freezeSurface(id, frozen),
  surfaceDetach: (id: number) => display?.detachSurface(id),
  fsStat: (path: string) => files().stat(path),
  fsList: (path: string, who: Credentials) => files().list(path, who),
  fsRead: async (path: string, who: Credentials, range?: { offset: number; length: number }) => {
    const data = await files().read(path, who, range);
    return transfer(data, [data.buffer]);
  },
  fsStreamUrl: (path: string, who: Credentials) => files().streamUrl(path, who),
  fsWrite: (path: string, data: Uint8Array, who: Credentials) => files().write(path, data, who),
  fsMkdir: (path: string, who: Credentials) => files().mkdir(path, who),
  fsRename: (from: string, to: string, who: Credentials) => files().rename(from, to, who),
  fsCopy: (from: string, to: string, who: Credentials) => files().copy(from, to, who),
  fsRemove: (path: string, who: Credentials) => files().remove(path, who),
  fsChmod: (path: string, mode: number, who: Credentials) => files().chmod(path, mode, who),
  fsSearch: (query: string, roots: string[], limit: number, who: Credentials) =>
    files().search(query, roots, who, limit),
  fsUsage: () => files().usage(),
} satisfies WorkerApi);

/** How long a save waits for Linux's file requests to be answered. */
const SAVE_WAIT_MS = 15_000;

let emulator: V86Emulator | null = null;
let bridge: FsBridge | null = null;
let display: Display | null = null;

function files(): FsBridge {
  if (!bridge) throw new Error('The file system is not available yet');
  return bridge;
}

function screen(): Display {
  if (!display) throw new Error('The display is not available yet');
  return display;
}

/** Where the deployed image lives. */
let imagesUrl = '';
/** What the deployed image is called and where its tree is, once loaded. */
let deployedImage: ImageManifest | null = null;
/** Emulator options of the running machine (see SavedStateMeta.options). */
let machineOptions: Record<string, unknown> = {};
/** The image the running machine was created from, if known (see SavedStateMeta). */
let machineImage: string | null = null;
/** File requests the running machine was restored with and that stay unanswered. */
let lostRequests = 0;
const encoder = new TextEncoder();

/* ------------------------------------------------------------------------ */
/* Network                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * v86 resolves the guest's DNS by POSTing to `https://<doh_server>/dns-query`.
 * Pointing it at a placeholder host and redirecting that here lets the relay
 * answer, whatever scheme and path it is served on.
 */
const DOH_PLACEHOLDER = 'pepol-relay.invalid';
let dnsUrl: string | null = null;
const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (dnsUrl && url.startsWith(`https://${DOH_PLACEHOLDER}/`)) return nativeFetch(dnsUrl, init);
  return nativeFetch(input, init);
};

/** Reports the relay connection whenever it changes. */
function watchNetwork(machine: V86Emulator) {
  let last: NetworkState | null = null;
  const check = () => {
    const socket = machine.network_adapter?.wispws;
    const state: NetworkState = !machine.network_adapter
      ? 'disabled'
      : socket?.readyState === WebSocket.OPEN
        ? 'online'
        : socket?.readyState === WebSocket.CONNECTING
          ? 'connecting'
          : 'offline';
    if (state !== last) {
      last = state;
      emit('network', state);
    }
  };
  check();
  setInterval(check, 1000);
}

/* ------------------------------------------------------------------------ */
/* Serial ports                                                              */
/* ------------------------------------------------------------------------ */

/**
 * Collects bytes from a serial port into lines and flushes them in batches
 * once the emulator yields, instead of posting one message per byte.
 */
function lineCollector(onLines: (lines: string[]) => void) {
  let current: number[] = [];
  let lines: string[] = [];
  let scheduled = false;
  const decoder = new TextDecoder();

  const flush = () => {
    scheduled = false;
    if (lines.length === 0) return;
    const batch = lines;
    lines = [];
    onLines(batch);
  };

  return (byte: number) => {
    if (byte === 0x0a) {
      lines.push(decoder.decode(new Uint8Array(current)).replace(/\r$/, ''));
      current = [];
      if (!scheduled) {
        scheduled = true;
        queueMicrotask(flush);
      }
    } else {
      current.push(byte);
    }
  };
}

/* ------------------------------------------------------------------------ */
/* Boot progress                                                             */
/* ------------------------------------------------------------------------ */

/** Console messages that mark progress through a cold boot. */
const MILESTONES: [RegExp, number, string][] = [
  [/^Linux version/, 0.05, 'Starting the Linux kernel'],
  [/PCI: Using configuration/, 0.2, 'Detecting hardware'],
  [/9p: Installing/, 0.35, 'Loading drivers'],
  [/VFS: Mounted root/, 0.5, 'Mounting the file system'],
  [/^Run \/sbin\/init/, 0.6, 'Starting services'],
  [/^nimbus-boot: mounting/, 0.7, 'Mounting file systems'],
  [/^nimbus-boot: configuring/, 0.8, 'Configuring the system'],
  [/^nimbus-boot: starting network/, 0.9, 'Starting the network'],
  [/^nimbus-boot: system ready/, 1, 'Almost there'],
];

function reportProgress(progress: BootProgress) {
  emit('progress', progress);
}

/* ------------------------------------------------------------------------ */
/* API                                                                        */
/* ------------------------------------------------------------------------ */

async function boot(options: BootOptions): Promise<void> {
  if (emulator) throw new Error('The machine is already running');

  const manifest: ImageManifest = await loadManifest(options.imagesUrl);
  imagesUrl = options.imagesUrl;
  deployedImage = manifest;
  const url = (file: string) => new URL(file, options.imagesUrl).href;

  let savedState: ArrayBuffer | null = null;
  let savedImage: string | null = null;
  // A saved machine is restored with the options it was saved with, which
  // a newer image may have changed (more video memory, say).
  let savedOptions: Record<string, unknown> | null = null;
  if (options.resume) {
    const meta = await readStateMeta();
    savedOptions = meta && savedMachineOptions(meta, manifest.v86);
    if (meta && savedOptions) {
      savedImage = meta.image ?? null;
      reportProgress({
        mode: 'resume',
        stage: 'download',
        fraction: 0.2,
        message: 'Loading your session',
      });
      savedState = await readState();
    }
  }

  const mode: BootMode = savedState ? 'resume' : manifest.files.state ? 'snapshot' : 'cold';
  // A resumed machine keeps the system it was created from.
  machineImage = savedState ? savedImage : manifest.builtAt;
  machineOptions = savedState && savedOptions ? savedOptions : manifest.v86;

  dnsUrl = options.network?.dns ?? null;
  const netDevice = options.network
    ? {
        ...(machineOptions.net_device as object),
        relay_url: options.network.wisp,
        dns_method: 'doh',
        doh_server: DOH_PLACEHOLDER,
      }
    : machineOptions.net_device;

  const config: Record<string, unknown> = {
    ...machineOptions,
    net_device: netDevice,
    wasm_path: options.wasmUrl,
    bios: { url: url('bios/seabios.bin') },
    vga_bios: { url: url('bios/vgabios.bin') },
    filesystem: { baseurl: url(manifest.files.rootfs.base) },
    autostart: true,
  };

  if (mode === 'resume' && savedState) {
    config.initial_state = { buffer: savedState };
  } else if (mode === 'snapshot' && manifest.files.state) {
    config.initial_state = { url: url(manifest.files.state.url) };
  } else {
    config.bzimage = { url: url(manifest.files.bzImage.url) };
    config.filesystem = {
      baseurl: url(manifest.files.rootfs.base),
      basefs: url(manifest.files.rootfs.url),
    };
  }

  const expectedSizes = new Map<string, number>([
    [url('bios/seabios.bin'), 128 * 1024],
    [url('bios/vgabios.bin'), 36 * 1024],
  ]);
  if (mode === 'snapshot' && manifest.files.state) {
    expectedSizes.set(url(manifest.files.state.url), manifest.files.state.size);
  }
  if (mode === 'cold') {
    expectedSizes.set(url(manifest.files.bzImage.url), manifest.files.bzImage.size);
    expectedSizes.set(url(manifest.files.rootfs.url), manifest.files.rootfs.size);
  }
  const loaded = new Map<string, number>();

  reportProgress({ mode, stage: 'download', fraction: 0, message: 'Loading the system' });

  const machine = new V86(config) as V86Emulator;
  emulator = machine;

  machine.add_listener('download-progress', (event) => {
    const e = event as { file_name: string; loaded: number; total: number };
    if (e.total) expectedSizes.set(e.file_name, e.total);
    loaded.set(e.file_name, e.loaded);
    let done = 0;
    let total = 0;
    for (const [file, size] of expectedSizes) {
      total += size;
      done += Math.min(loaded.get(file) ?? 0, size);
    }
    reportProgress({
      mode,
      stage: 'download',
      fraction: total ? done / total : 0,
      message: 'Loading the system',
    });
  });

  let milestone = 0;
  machine.add_listener(
    'serial0-output-byte',
    lineCollector((lines) => {
      emit('console', lines);
      if (mode !== 'cold') return;
      for (const line of lines) {
        for (let i = milestone; i < MILESTONES.length; i++) {
          const entry = MILESTONES[i];
          if (!entry) break;
          const [pattern, fraction, message] = entry;
          if (pattern.test(line)) {
            milestone = i + 1;
            reportProgress({
              mode,
              stage: fraction >= 0.6 ? 'userspace' : 'kernel',
              fraction,
              message,
            });
          }
        }
      }
    }),
  );

  machine.add_listener(
    'serial1-output-byte',
    lineCollector((lines) => {
      emit('agent', lines);
    }),
  );

  await new Promise<void>((resolve) => {
    machine.add_listener('emulator-loaded', () => {
      // The restored machine has not run yet, so no request is in flight.
      lostRequests = pendingRequests(machine);
      resolve();
    });
  });

  // v86 creates its filesystem during asynchronous initialisation, so the
  // bridge can only attach once the machine has loaded.
  if (machine.fs9p) {
    streamVideos(machine.fs9p.storage);
    bridge = new FsBridge(machine.fs9p);
    watchFilesystem(machine.fs9p, (changes) => emit('fs', changes));
  }

  watchNetwork(machine);
  display = new Display(machine, (state) => {
    emit('display', state);
  });

  if (mode !== 'cold') {
    reportProgress({ mode, stage: 'restore', fraction: 1, message: 'Restoring your session' });
  }

  emit('started', {
    mode,
    memorySize: machineOptions.memory_size as number,
    user: manifest.user,
    alpine: manifest.alpine,
    image: manifest.builtAt,
    outdated: machineImage !== manifest.builtAt,
  });
}

/** The projects' folder in the home folder; the pack's top level are the folders inside it. */
const PROJECTS_FOLDER = 'Development Tools';

async function installProjects(installed: string, home: string): Promise<string | null> {
  const fs = emulator?.fs9p;
  if (!fs) throw new Error('The file system is not available yet');
  const base = new URL('projects/', imagesUrl).href;
  const version = await installPack(fs, { base, home, folder: PROJECTS_FOLDER, installed });
  if (version) emit('fs', { dirs: [home, `${home}/${PROJECTS_FOLDER}`], files: [] });
  return version;
}

/** The owner's books, for machines of a deployment that has them (see docs/deploy.md). */
const BOOKS_FOLDER = 'Books';

async function installBooks(installed: string, home: string): Promise<string | null> {
  const fs = emulator?.fs9p;
  if (!fs) throw new Error('The file system is not available yet');
  // Until books have arrived the shelf is empty, not missing: Files links to it.
  // Once they have, a folder the owner removed stays removed.
  if (!installed && ensureHomeFolder(fs, home, BOOKS_FOLDER)) {
    emit('fs', { dirs: [home], files: [] });
  }
  const base = new URL('books/', imagesUrl).href;
  const version = await installPack(fs, { base, home, folder: BOOKS_FOLDER, installed });
  if (version) emit('fs', { dirs: [home, `${home}/${BOOKS_FOLDER}`], files: [] });
  return version;
}

/** The owner's own folders, for machines of a deployment that has them (see docs/deploy.md). */
const DOCUMENTS_FOLDER = 'Documents';

async function installDocuments(installed: string, home: string): Promise<string | null> {
  const fs = emulator?.fs9p;
  if (!fs) throw new Error('The file system is not available yet');
  const base = new URL('documents/', imagesUrl).href;
  const version = await installPack(fs, { base, home, folder: DOCUMENTS_FOLDER, installed });
  if (version) emit('fs', { dirs: [home, `${home}/${DOCUMENTS_FOLDER}`], files: [] });
  return version;
}

/** The owner's films, played straight from the server (see docs/deploy.md). */
const VIDEOS_FOLDER = 'Videos';
/** Posters and seek pictures, made by the pack, so a newer pack brings newer ones. */
const VIDEOS_METADATA = '.meta';

async function installVideos(installed: string, home: string): Promise<string | null> {
  const fs = emulator?.fs9p;
  if (!fs) throw new Error('The file system is not available yet');
  const base = new URL('videos/', imagesUrl).href;
  const version = await installPack(fs, {
    base,
    home,
    folder: VIDEOS_FOLDER,
    installed,
    replace: [VIDEOS_METADATA],
  });
  if (version) emit('fs', { dirs: [home, `${home}/${VIDEOS_FOLDER}`], files: [] });
  return version;
}

/** The owner's songs, played straight from the server (see docs/deploy.md). */
const MUSIC_FOLDER = 'Music';

async function installMusic(installed: string, home: string): Promise<string | null> {
  const fs = emulator?.fs9p;
  if (!fs) throw new Error('The file system is not available yet');
  const base = new URL('music/', imagesUrl).href;
  const version = await installPack(fs, { base, home, folder: MUSIC_FOLDER, installed });
  if (version) emit('fs', { dirs: [home, `${home}/${MUSIC_FOLDER}`], files: [] });
  return version;
}

async function addSystemFiles(installed: string): Promise<string | null> {
  const fs = emulator?.fs9p;
  if (!fs) throw new Error('The file system is not available yet');
  if (!deployedImage || machineImage === deployedImage.builtAt) return null;
  if (installed === deployedImage.builtAt) return null;
  const nodes = await fetchTree(new URL(deployedImage.files.rootfs.url, imagesUrl).href);
  mergeTree(fs, 0, systemFolders(nodes));
  return deployedImage.builtAt;
}

function sendAgent(lines: string[]): void {
  if (!emulator) return;
  emulator.serial_send_bytes(1, encoder.encode(lines.map((line) => `${line}\n`).join('')));
}

/**
 * Saves the machine between two filesystem requests, so that none is lost
 * (see virtio-9p.ts). save_state reads the state before it first awaits.
 */
async function snapshot(machine: V86Emulator): Promise<ArrayBuffer> {
  await whenRequestsAnswered(machine, lostRequests, SAVE_WAIT_MS);
  return machine.save_state();
}

async function saveState(): Promise<ArrayBuffer> {
  if (!emulator) throw new Error('The machine is not running');
  const state = await snapshot(emulator);
  return transfer(state, [state]);
}

function toInfo(meta: SavedStateMeta): SavedStateInfo {
  return { savedAt: meta.savedAt, size: meta.size, rawSize: meta.rawSize, backend: meta.backend };
}

async function persistState(): Promise<SavedStateInfo> {
  if (!emulator) throw new Error('The machine is not running');
  const state = await snapshot(emulator);
  return toInfo(await writeState(state, machineOptions, machineImage));
}

async function savedStateInfo(): Promise<SavedStateInfo | null> {
  const meta = await readStateMeta();
  return meta ? toInfo(meta) : null;
}

async function clearSavedState(): Promise<void> {
  await clearState();
}

async function pause(): Promise<void> {
  await emulator?.stop();
}

async function resume(): Promise<void> {
  await emulator?.run();
}

globalThis.addEventListener('error', (event) => {
  emit('fatal', event.message || 'The virtual machine crashed');
});
globalThis.addEventListener('unhandledrejection', (event) => {
  const reason: unknown = event.reason;
  emit('fatal', reason instanceof Error ? reason.message : String(reason));
});
