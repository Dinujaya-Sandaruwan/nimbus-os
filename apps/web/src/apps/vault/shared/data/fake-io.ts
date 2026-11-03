/** An in-memory filesystem for the vault's tests. */
import type { IoChanges, IoEntry, VaultIo } from '../types';

interface FakeFile {
  id: number;
  bytes: Uint8Array;
  mtime: number;
}

export class FakeIo implements VaultIo {
  readonly files = new Map<string, FakeFile>();
  readonly dirs = new Set<string>();
  readonly reads: string[] = [];
  readonly writes: string[] = [];
  readonly listeners = new Set<(changes: IoChanges) => void>();
  failReads = new Set<string>();
  failWrites = false;
  /** Holds every read until released, for catching loading states. */
  gate: Promise<void> | null = null;
  private nextId = 100;
  private clock = 1000;

  constructor(tree: Record<string, string | Uint8Array> = {}) {
    for (const [path, content] of Object.entries(tree)) this.put(path, content);
  }

  /** Changes a file as another program would, telling nobody until `notify`. */
  put(path: string, content: string | Uint8Array): void {
    let at = path.lastIndexOf('/');
    while (at > 0) {
      this.dirs.add(path.slice(0, at));
      at = path.lastIndexOf('/', at - 1);
    }
    const known = this.files.get(path);
    this.clock += 1000;
    this.files.set(path, {
      id: known?.id ?? this.nextId++,
      bytes: typeof content === 'string' ? new TextEncoder().encode(content) : content,
      mtime: this.clock,
    });
  }

  remove(path: string): void {
    this.files.delete(path);
  }

  text(path: string): string | undefined {
    const file = this.files.get(path);
    return file && new TextDecoder('utf-8', { ignoreBOM: true }).decode(file.bytes);
  }

  notify(changes: Partial<IoChanges>): void {
    for (const listener of this.listeners) listener({ dirs: [], files: [], ...changes });
  }

  private entry(path: string): IoEntry | null {
    const name = path.slice(path.lastIndexOf('/') + 1);
    const file = this.files.get(path);
    if (file) {
      return {
        id: file.id,
        name,
        path,
        type: 'file',
        size: file.bytes.length,
        mtime: file.mtime,
      };
    }
    if (this.dirs.has(path)) return { id: 1, name, path, type: 'directory', size: 0, mtime: 0 };
    return null;
  }

  stat = (path: string) => Promise.resolve(this.entry(path));

  list = (path: string) => {
    if (!this.dirs.has(path)) return Promise.reject(new Error('No such folder'));
    const children = new Set<string>();
    const prefix = `${path}/`;
    for (const known of [...this.files.keys(), ...this.dirs]) {
      if (known.startsWith(prefix)) {
        children.add(prefix + (known.slice(prefix.length).split('/')[0] ?? ''));
      }
    }
    return Promise.resolve(
      [...children].map((child) => this.entry(child)).filter((entry) => entry !== null),
    );
  };

  read = async (path: string) => {
    this.reads.push(path);
    if (this.gate) await this.gate;
    if (this.failReads.has(path)) throw new Error('Read failed');
    const file = this.files.get(path);
    if (!file) throw new Error('No such file');
    return file.bytes;
  };

  write = (path: string, data: string) => {
    if (this.failWrites) return Promise.reject(new Error('Disk full'));
    this.writes.push(path);
    this.put(path, data);
    return Promise.resolve();
  };

  onChange = (listener: (changes: IoChanges) => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}
