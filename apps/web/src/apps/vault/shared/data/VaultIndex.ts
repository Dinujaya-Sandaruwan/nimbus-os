/**
 * Everything known about a vault's files, built up in the background. Folders
 * are listed first, so the tree appears quickly; then notes are read one at a
 * time, newest first, because a packed vault fetches each file the first time
 * it's read, and a slow machine shouldn't be kept any busier. Each stage is
 * published as it goes, so nothing has to pretend the vault is empty.
 */
import { decodeNote } from '../decode';
import { extractFacts, NO_FACTS, type NoteFacts } from '../markdown/facts';
import { fileName, folderOf, isNote } from '../resolve';
import type { IndexSnapshot, IoChanges, IoEntry, VaultFile, VaultIo } from '../types';

/** Notes bigger than this are left out of the index; opening them still works. */
const MAX_INDEXED_BYTES = 2 * 1024 * 1024;
/** Above this much note text in memory, search leaves further notes out. */
const MAX_HELD_CHARS = 64 * 1024 * 1024;
const PUBLISH_EVERY_MS = 400;
const CHANGE_SETTLE_MS = 250;

interface NoteRecord {
  mtime: number;
  size: number;
  text: string | null;
  facts: NoteFacts;
}

/** The last vault closed, so reopening it doesn't read every note again. */
let remembered: { root: string; records: Map<string, NoteRecord> } | null = null;

/** For tests: forgets what the last vault read. */
export function forgetRememberedVault(): void {
  remembered = null;
}

const nextTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export class VaultIndex {
  private readonly listeners = new Set<() => void>();
  private readonly folders = new Set<string>();
  private readonly files = new Map<string, VaultFile>();
  private readonly facts = new Map<string, NoteFacts>();
  private readonly records: Map<string, NoteRecord>;
  private readonly queue: string[] = [];
  private readonly queued = new Set<string>();
  private readonly pendingDirs = new Set<string>();
  private readonly pendingIds = new Set<number>();
  private snapshot: IndexSnapshot;
  private filesVersion = 0;
  private notesVersion = 0;
  private failed = 0;
  private held = 0;
  private disposed = false;
  private pumping = false;
  private crawling = false;
  private listed = false;
  private lastPublish = 0;
  private publishTimer: ReturnType<typeof setTimeout> | null = null;
  private changeTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(
    readonly root: string,
    private readonly io: VaultIo,
  ) {
    this.records = remembered?.root === root ? remembered.records : new Map<string, NoteRecord>();
    this.snapshot = this.compose('checking', null, false);
  }

  private compose(status: IndexSnapshot['status'], error: string | null, isVault: boolean) {
    const notes = [...this.files.values()].filter((file) => file.isNote);
    const read = notes.filter((file) => this.isFresh(file)).length;
    return {
      root: this.root,
      status,
      error,
      isVault,
      listed: this.listed,
      folders: this.folders,
      files: this.files,
      facts: this.facts,
      progress: { read, total: notes.length, failed: this.failed },
      filesVersion: this.filesVersion,
      notesVersion: this.notesVersion,
    };
  }

  private isFresh(file: VaultFile): boolean {
    const record = this.records.get(file.rel);
    return !!record && record.mtime === file.mtime && record.size === file.size;
  }

  /** A method, as async code must look afresh each time it comes back. */
  private isDisposed(): boolean {
    return this.disposed;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): IndexSnapshot => this.snapshot;

  private publish(status = this.snapshot.status, error = this.snapshot.error): void {
    if (this.publishTimer) clearTimeout(this.publishTimer);
    this.publishTimer = null;
    this.lastPublish = Date.now();
    this.snapshot = this.compose(status, error, this.snapshot.isVault);
    for (const listener of this.listeners) listener();
  }

  /** Publishes soon, not more than a couple of times a second. */
  private publishSoon(): void {
    if (this.publishTimer || this.isDisposed()) return;
    const wait = Math.max(0, PUBLISH_EVERY_MS - (Date.now() - this.lastPublish));
    this.publishTimer = setTimeout(() => this.publish(), wait);
  }

  start(): void {
    this.unsubscribe = this.io.onChange((changes) => this.onChange(changes));
    void this.crawl();
  }

  dispose(): void {
    this.disposed = true;
    this.unsubscribe?.();
    if (this.publishTimer) clearTimeout(this.publishTimer);
    if (this.changeTimer) clearTimeout(this.changeTimer);
    remembered = { root: this.root, records: this.records };
  }

  /** Looks at the root again, after a "not found" or an error. */
  recheck(): void {
    if (!this.crawling) void this.crawl();
  }

  private async crawl(): Promise<void> {
    this.crawling = true;
    try {
      const root = await this.io.stat(this.root);
      if (this.isDisposed()) return;
      if (!root) {
        this.clearAll();
        this.publish('missing', null);
        return;
      }
      this.publish('crawling', null);
      this.folders.add('');
      const pending = [''];
      for (let dir = pending.shift(); dir !== undefined; dir = pending.shift()) {
        try {
          pending.push(...(await this.listDir(dir)));
        } catch (error) {
          // The root failing is fatal; an unreadable folder further in isn't.
          if (dir === '') throw error;
        }
        if (this.isDisposed()) return;
        this.publishSoon();
      }
      this.listed = true;
      this.publish();
      void this.pump();
    } catch (error) {
      if (!this.isDisposed()) {
        this.publish('error', error instanceof Error ? error.message : String(error));
      }
    } finally {
      this.crawling = false;
    }
  }

  private clearAll(): void {
    this.listed = false;
    this.folders.clear();
    this.files.clear();
    this.facts.clear();
    this.queue.length = 0;
    this.queued.clear();
    this.filesVersion++;
    this.notesVersion++;
  }

  private absolute(rel: string): string {
    return rel ? `${this.root}/${rel}` : this.root;
  }

  /** Lists one folder into the index and returns its new subfolders. */
  private async listDir(dir: string): Promise<string[]> {
    const entries = await this.io.list(this.absolute(dir));
    if (this.isDisposed()) return [];
    if (dir === '' && entries.some((entry) => entry.name === '.obsidian')) {
      this.snapshot = { ...this.snapshot, isVault: true };
    }

    const seen = new Set<string>();
    const subfolders: string[] = [];
    let changed = false;
    for (const entry of entries) {
      // Hidden things are settings, version control and the vault's own trash.
      if (entry.name.startsWith('.')) continue;
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      seen.add(rel);
      if (entry.type === 'directory') {
        if (!this.folders.has(rel)) {
          this.folders.add(rel);
          subfolders.push(rel);
          changed = true;
        }
      } else if (this.isFileEntry(entry)) {
        if (this.remember(rel, entry)) changed = true;
      }
    }

    // Whatever this folder used to hold but doesn't now has gone.
    for (const rel of this.childrenOf(dir)) {
      if (!seen.has(rel)) {
        this.forget(rel);
        changed = true;
      }
    }
    if (changed) this.filesVersion++;
    return subfolders;
  }

  /** A link to a file reads as that file; a link to a folder could loop forever. */
  private isFileEntry(entry: IoEntry): boolean {
    return entry.type === 'file' || (entry.type === 'symlink' && entry.targetType === 'file');
  }

  private *childrenOf(dir: string): Generator<string> {
    for (const rel of this.files.keys()) if (folderOf(rel) === dir) yield rel;
    for (const rel of this.folders) if (rel && folderOf(rel) === dir) yield rel;
  }

  private forget(rel: string): void {
    if (this.folders.delete(rel)) {
      const prefix = `${rel}/`;
      for (const key of [...this.files.keys()]) if (key.startsWith(prefix)) this.dropFile(key);
      for (const key of [...this.folders]) if (key.startsWith(prefix)) this.folders.delete(key);
      return;
    }
    this.dropFile(rel);
  }

  private dropFile(rel: string): void {
    this.files.delete(rel);
    if (this.facts.delete(rel)) this.notesVersion++;
    const record = this.records.get(rel);
    if (record?.text) this.held -= record.text.length;
    this.records.delete(rel);
    this.queued.delete(rel);
  }

  /** Notes a file as listed. Returns whether it's new to the index. */
  private remember(rel: string, entry: IoEntry): boolean {
    const known = this.files.get(rel);
    const note = isNote(rel);
    const file: VaultFile = {
      rel,
      name: fileName(rel),
      id: entry.id,
      size: entry.size,
      mtime: entry.mtime,
      isNote: note,
    };
    this.files.set(rel, file);
    if (note) {
      const record = this.records.get(rel);
      if (record && this.isFresh(file)) {
        if (this.facts.get(rel) !== record.facts) {
          this.facts.set(rel, record.facts);
          this.notesVersion++;
        }
      } else if (entry.size > MAX_INDEXED_BYTES) {
        this.facts.set(rel, NO_FACTS);
        this.storeRecord(rel, { mtime: file.mtime, size: file.size, text: null, facts: NO_FACTS });
      } else {
        this.enqueue(rel);
      }
    }
    return !known;
  }

  private enqueue(rel: string): void {
    if (this.queued.has(rel)) return;
    this.queued.add(rel);
    this.queue.push(rel);
  }

  private storeRecord(rel: string, record: NoteRecord): void {
    const previous = this.records.get(rel);
    if (previous?.text) this.held -= previous.text.length;
    if (record.text) this.held += record.text.length;
    this.records.set(rel, record);
  }

  private takeNext(): string | undefined {
    // Newest first: those are the notes most likely to be looked for.
    let best = -1;
    let bestTime = -Infinity;
    for (let i = 0; i < this.queue.length; i++) {
      const rel = this.queue[i] ?? '';
      const mtime = this.files.get(rel)?.mtime ?? -1;
      if (mtime > bestTime) {
        bestTime = mtime;
        best = i;
      }
    }
    if (best === -1) return undefined;
    const [rel] = this.queue.splice(best, 1);
    return rel;
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    let lastTurn = Date.now();
    try {
      for (let rel = this.takeNext(); rel !== undefined; rel = this.takeNext()) {
        if (this.isDisposed()) return;
        if (!this.queued.delete(rel) || !this.files.has(rel)) continue;
        await this.readNote(rel);
        if (this.isDisposed()) return;
        this.publishSoon();
        if (Date.now() - lastTurn > 8) {
          await nextTurn();
          lastTurn = Date.now();
        }
      }
      if (this.isDisposed()) return;
      this.publish('ready', null);
    } finally {
      this.pumping = false;
    }
  }

  private async readNote(rel: string): Promise<void> {
    const before = this.files.get(rel);
    if (!before) return;
    try {
      const bytes = await this.io.read(this.absolute(rel));
      if (this.isDisposed()) return;
      const decoded = decodeNote(bytes);
      this.ingestText(rel, decoded?.text ?? '', before.mtime, before.size, decoded === null);
    } catch {
      this.failed++;
      // Counted as read for progress, so a bad file can't leave it stuck.
      this.storeRecord(rel, {
        mtime: before.mtime,
        size: before.size,
        text: null,
        facts: NO_FACTS,
      });
      this.facts.set(rel, NO_FACTS);
    }
  }

  private ingestText(
    rel: string,
    text: string,
    mtime: number,
    size: number,
    unreadable = false,
  ): void {
    const facts = unreadable ? NO_FACTS : extractFacts(text);
    const keep = !unreadable && this.held + text.length <= MAX_HELD_CHARS;
    this.storeRecord(rel, { mtime, size, text: keep ? text : null, facts });
    this.facts.set(rel, facts);
    this.notesVersion++;
  }

  /** Resolves once every folder has been listed, or there's nothing to list. */
  async whenListed(): Promise<void> {
    while (!this.isListed() && !this.isDisposed()) {
      const { status } = this.snapshot;
      if (status === 'missing' || status === 'error') return;
      await new Promise<void>((resolve) => {
        const stop = this.subscribe(() => {
          stop();
          resolve();
        });
      });
    }
  }

  private isListed(): boolean {
    return this.listed;
  }

  /** The note's text as last read, for search and embeds. */
  textOf(rel: string): string | null {
    return this.records.get(rel)?.text ?? null;
  }

  /** The note's text, if what's held still matches the file as last listed. */
  freshText(rel: string): string | null {
    const file = this.files.get(rel);
    return file && this.isFresh(file) ? this.textOf(rel) : null;
  }

  /** Takes in a note that was just read or saved elsewhere, saving a second read. */
  ingest(rel: string, text: string, entry: IoEntry): void {
    if (this.isDisposed()) return;
    const known = this.files.has(rel);
    this.files.set(rel, {
      rel,
      name: fileName(rel),
      id: entry.id,
      size: entry.size,
      mtime: entry.mtime,
      isNote: isNote(rel),
    });
    if (!known) this.filesVersion++;
    this.queued.delete(rel);
    this.ingestText(rel, text, entry.mtime, entry.size);
    this.publishSoon();
  }

  /* ------------------------------------------------------- watching changes */

  private isInside(path: string): boolean {
    return path === this.root || path.startsWith(`${this.root}/`);
  }

  private onChange(changes: IoChanges): void {
    if (this.snapshot.status === 'missing') {
      // Waiting for the vault to arrive: anything on the way to it is worth a look.
      const relevant = changes.dirs.some(
        (dir) => this.isInside(dir) || this.root.startsWith(`${dir}/`),
      );
      if (relevant) this.settle();
      return;
    }
    for (const dir of changes.dirs) {
      if (!this.isInside(dir)) continue;
      const rel = dir === this.root ? '' : dir.slice(this.root.length + 1);
      if (rel.split('/').some((part) => part.startsWith('.'))) continue;
      this.pendingDirs.add(rel);
    }
    for (const id of changes.files) this.pendingIds.add(id);
    if (this.pendingDirs.size || this.pendingIds.size) this.settle();
  }

  private settle(): void {
    if (this.changeTimer) clearTimeout(this.changeTimer);
    this.changeTimer = setTimeout(() => void this.applyChanges(), CHANGE_SETTLE_MS);
  }

  private async applyChanges(): Promise<void> {
    this.changeTimer = null;
    if (this.isDisposed()) return;
    if (this.snapshot.status === 'missing') {
      this.recheck();
      return;
    }
    if (this.crawling) {
      this.settle();
      return;
    }
    const dirs = [...this.pendingDirs];
    const ids = new Set(this.pendingIds);
    this.pendingDirs.clear();
    this.pendingIds.clear();

    const rootGone = dirs.includes('') && !(await this.io.stat(this.root));
    if (this.isDisposed()) return;
    if (rootGone) {
      this.clearAll();
      this.publish('missing', null);
      return;
    }

    const pending = dirs.filter((dir) => dir === '' || this.folders.has(dir));
    for (let dir = pending.shift(); dir !== undefined; dir = pending.shift()) {
      try {
        pending.push(...(await this.listDir(dir)));
      } catch {
        // Gone already; the listing of its parent will catch that.
      }
      if (this.isDisposed()) return;
    }

    if (ids.size) {
      for (const file of [...this.files.values()]) {
        if (!ids.has(file.id)) continue;
        const entry = await this.io.stat(this.absolute(file.rel));
        if (this.isDisposed()) return;
        if (entry) this.remember(file.rel, entry);
        else this.dropFile(file.rel);
      }
    }

    this.publish(this.queue.length ? 'crawling' : this.snapshot.status);
    if (this.queue.length) void this.pump();
  }
}
