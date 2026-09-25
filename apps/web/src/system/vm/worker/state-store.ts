/**
 * Durable storage for saved machine states, used from the emulator worker.
 *
 * States are gzip-compressed and written to the Origin Private File System
 * when available (fast, large, not limited by structured-clone copies),
 * falling back to IndexedDB. A small metadata record describes the saved
 * state, including the emulator options it must be restored with.
 */
import { del, get, set } from 'idb-keyval';

const FILE_NAME = 'machine-state.bin.gz';
const IDB_DATA_KEY = 'nimbus.machine-state';
const IDB_META_KEY = 'nimbus.machine-state.meta';

export interface SavedStateMeta {
  savedAt: number;
  /** Compressed size in bytes. */
  size: number;
  /** Uncompressed size in bytes. */
  rawSize: number;
  /** Fingerprint of the emulator configuration the state belongs to. */
  machine: string;
  /**
   * The emulator options the machine runs with (memory, devices, kernel
   * command line). A v86 state only restores into an identical machine, so
   * a saved machine keeps them when a newer image changes them. Missing for
   * machines saved before this was recorded; see savedMachineOptions().
   */
  options?: Record<string, unknown>;
  /**
   * Build time of the Linux image the machine was created from. A saved
   * machine keeps its own system when a newer image is deployed. Missing
   * for machines saved before this was recorded.
   */
  image?: string;
  backend: 'opfs' | 'idb';
}

interface SyncHandle {
  truncate(size: number): void;
  write(buffer: BufferSource, options?: { at: number }): number;
  read(buffer: BufferSource, options?: { at: number }): number;
  getSize(): number;
  flush(): void;
  close(): void;
}

/** Not every browser offers both write APIs, notably Safari in workers. */
interface PortableFileHandle {
  createWritable?: () => Promise<FileSystemWritableFileStream>;
  createSyncAccessHandle?: () => Promise<SyncHandle>;
}

type Bytes = Uint8Array<ArrayBuffer>;

async function opfsRoot(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await navigator.storage.getDirectory();
  } catch {
    return null;
  }
}

async function transform(
  data: BufferSource,
  stream: CompressionStream | DecompressionStream,
): Promise<Bytes> {
  const output = new Blob([data]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

export const gzip = (data: BufferSource) => transform(data, new CompressionStream('gzip'));
export const gunzip = (data: BufferSource) => transform(data, new DecompressionStream('gzip'));

async function writeOpfs(root: FileSystemDirectoryHandle, data: Bytes): Promise<boolean> {
  const handle = (await root.getFileHandle(FILE_NAME, { create: true })) as PortableFileHandle;
  if (handle.createWritable) {
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
    return true;
  }
  if (handle.createSyncAccessHandle) {
    const access = await handle.createSyncAccessHandle();
    try {
      access.truncate(0);
      access.write(data, { at: 0 });
      access.flush();
    } finally {
      access.close();
    }
    return true;
  }
  return false;
}

export async function writeState(
  state: ArrayBuffer,
  options: Record<string, unknown>,
  image: string | null,
): Promise<SavedStateMeta> {
  const compressed = await gzip(state);
  const root = await opfsRoot();
  let backend: SavedStateMeta['backend'] = 'idb';
  if (root && (await writeOpfs(root, compressed).catch(() => false))) {
    backend = 'opfs';
    await del(IDB_DATA_KEY);
  } else {
    await set(IDB_DATA_KEY, compressed);
  }
  const meta: SavedStateMeta = {
    savedAt: Date.now(),
    size: compressed.byteLength,
    rawSize: state.byteLength,
    machine: machineFingerprint(options),
    options,
    backend,
  };
  if (image) meta.image = image;
  await set(IDB_META_KEY, meta);
  return meta;
}

export async function readStateMeta(): Promise<SavedStateMeta | null> {
  return (await get<SavedStateMeta>(IDB_META_KEY)) ?? null;
}

export async function readState(): Promise<ArrayBuffer | null> {
  const meta = await readStateMeta();
  if (!meta) return null;
  let compressed: Bytes | null = null;
  if (meta.backend === 'opfs') {
    const root = await opfsRoot();
    const handle = await root?.getFileHandle(FILE_NAME).catch(() => null);
    const file = await handle?.getFile();
    if (file) compressed = new Uint8Array(await file.arrayBuffer());
  } else {
    compressed = (await get<Bytes>(IDB_DATA_KEY)) ?? null;
  }
  if (!compressed) return null;
  const raw = await gunzip(compressed);
  return raw.buffer;
}

export async function clearState(): Promise<void> {
  await del(IDB_META_KEY);
  await del(IDB_DATA_KEY);
  const root = await opfsRoot();
  await root?.removeEntry(FILE_NAME).catch(() => undefined);
}

/** A stable fingerprint of the options a snapshot depends on. */
export function machineFingerprint(options: Record<string, unknown>): string {
  return JSON.stringify(options, Object.keys(options).sort());
}

/**
 * The emulator options to resume a saved machine with, or null when they
 * cannot be recovered. Machines saved before the options were recorded
 * only have the fingerprint: the top-level options, with the contents of
 * nested ones (net_device) dropped by its key filter. Those are taken from
 * the current image, which is what they were saved with.
 */
export function savedMachineOptions(
  meta: SavedStateMeta,
  current: Record<string, unknown>,
): Record<string, unknown> | null {
  if (meta.options) return meta.options;
  let parsed: unknown;
  try {
    parsed = JSON.parse(meta.machine);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const options: Record<string, unknown> = { ...parsed };
  if (typeof options.memory_size !== 'number') return null;
  for (const [key, value] of Object.entries(options)) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) continue;
    if (!(key in current)) return null;
    options[key] = current[key];
  }
  return options;
}
