/**
 * The notes that are open: what's on screen, what's on disk, and getting one
 * safely onto the other. The rule throughout is that typed text is never
 * lost. A save looks at the file first, and if someone else changed it the
 * save stops and asks; a failed save keeps the text and says so.
 */
import { decodeNote, encodeNote } from '../decode';
import { toggleTask } from '../markdown/blocks';
import type { PropertyValue } from '../markdown/frontmatter';
import { setProperty } from '../markdown/setProperty';
import { folderOf } from '../resolve';
import type { IoChanges, IoEntry, VaultIo } from '../types';

const SAVE_AFTER_MS = 800;
const CHECK_AFTER_MS = 150;
/** Bigger than this and a text box would freeze the window, so it stays closed. */
const MAX_OPEN_BYTES = 5 * 1024 * 1024;

export type DocumentStatus = 'loading' | 'ready' | 'failed' | 'undecodable' | 'toolarge';

export type Conflict = { kind: 'changed'; diskText: string | null } | { kind: 'deleted' };

export interface DocumentState {
  status: DocumentStatus;
  text: string;
  dirty: boolean;
  saving: boolean;
  /** Why the last save failed; the text is still here. */
  saveError: string | null;
  loadError: string | null;
  conflict: Conflict | null;
}

const LOADING: DocumentState = {
  status: 'loading',
  text: '',
  dirty: false,
  saving: false,
  saveError: null,
  loadError: null,
  conflict: null,
};

interface Entry {
  /** Stays the same through a rename, which is how a view can tell it's still the same note. */
  id: number;
  state: DocumentState;
  /** The text as last seen on disk. */
  disk: string;
  eol: '\n' | '\r\n';
  bom: boolean;
  baseline: IoEntry | null;
  timer: ReturnType<typeof setTimeout> | null;
  saving: Promise<boolean> | null;
  loading: Promise<void> | null;
  listeners: Set<() => void>;
  /** The owner chose their text over what the disk holds, so the next write goes ahead. */
  overrule: boolean;
  checks: number;
  /** Its file is on the move, so neither the old path nor the new one can be written yet. */
  held: boolean;
}

export interface DocumentHooks {
  /** Called with what's now on disk, after a read or save. */
  onRead?(rel: string, text: string, entry: IoEntry): void;
}

const same = (a: IoEntry | null, b: IoEntry | null) =>
  a?.id === b?.id && a?.mtime === b?.mtime && a?.size === b?.size;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export class DocumentStore {
  private readonly entries = new Map<string, Entry>();
  /** Where notes went, for typing that left before the screen had heard of the new name. */
  private readonly movedTo = new Map<string, string>();
  private nextId = 0;
  private readonly pendingChecks = new Set<string>();
  private checkTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly unsubscribe: () => void;

  constructor(
    readonly root: string,
    private readonly io: VaultIo,
    private readonly hooks: DocumentHooks = {},
  ) {
    this.unsubscribe = io.onChange((changes) => this.onChange(changes));
  }

  private absolute(rel: string): string {
    return `${this.root}/${rel}`;
  }

  private entry(rel: string): Entry {
    let entry = this.entries.get(rel);
    if (!entry) {
      entry = {
        id: this.nextId++,
        state: LOADING,
        disk: '',
        eol: '\n',
        bom: false,
        baseline: null,
        timer: null,
        saving: null,
        loading: null,
        listeners: new Set(),
        overrule: false,
        checks: 0,
        held: false,
      };
      this.entries.set(rel, entry);
      this.movedTo.delete(rel);
    }
    return entry;
  }

  private set(entry: Entry, patch: Partial<DocumentState>): void {
    entry.state = { ...entry.state, ...patch };
    for (const listener of entry.listeners) listener();
  }

  get(rel: string): DocumentState {
    return this.entries.get(rel)?.state ?? LOADING;
  }

  subscribe(rel: string, listener: () => void): () => void {
    const entry = this.entry(rel);
    entry.listeners.add(listener);
    return () => entry.listeners.delete(listener);
  }

  /** Makes sure the note is loaded, or on its way. */
  open(rel: string): Promise<void> {
    const entry = this.entry(rel);
    if (entry.state.status === 'ready') return Promise.resolve();
    entry.loading ??= this.load(rel, entry).finally(() => {
      entry.loading = null;
    });
    return entry.loading;
  }

  /** Tries reading again after a failure. */
  retryLoad(rel: string): Promise<void> {
    const entry = this.entry(rel);
    if (entry.state.status !== 'failed') return Promise.resolve();
    this.set(entry, { status: 'loading', loadError: null });
    return this.open(rel);
  }

  private async load(rel: string, entry: Entry): Promise<void> {
    try {
      const stat = await this.io.stat(this.absolute(rel));
      if (!stat) throw new Error('This note isn’t there any more.');
      if (stat.size > MAX_OPEN_BYTES) {
        entry.baseline = stat;
        this.set(entry, { status: 'toolarge' });
        return;
      }
      const bytes = await this.io.read(this.absolute(rel));
      this.adoptBytes(rel, entry, bytes, stat);
    } catch (error) {
      this.set(entry, { status: 'failed', loadError: messageOf(error) });
    }
  }

  private adoptBytes(rel: string, entry: Entry, bytes: Uint8Array, stat: IoEntry): void {
    const decoded = decodeNote(bytes);
    if (!decoded) {
      entry.baseline = stat;
      this.set(entry, { status: 'undecodable' });
      return;
    }
    entry.disk = decoded.text;
    entry.eol = decoded.eol;
    entry.bom = decoded.bom;
    entry.baseline = stat;
    entry.overrule = false;
    this.set(entry, {
      status: 'ready',
      text: decoded.text,
      dirty: false,
      saveError: null,
      loadError: null,
      conflict: null,
    });
    this.hooks.onRead?.(rel, decoded.text, stat);
  }

  /** Takes in typed text and saves it shortly after the typing stops. */
  edit(rel: string, text: string): void {
    const current = this.entries.has(rel) ? rel : (this.movedTo.get(rel) ?? rel);
    const entry = this.entries.get(current);
    if (entry?.state.status !== 'ready' || entry.state.text === text) return;
    this.set(entry, { text, dirty: text !== entry.disk });
    this.schedule(current, entry);
  }

  private schedule(rel: string, entry: Entry): void {
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      entry.timer = null;
      void this.save(rel);
    }, SAVE_AFTER_MS);
  }

  /** Ticks or unticks a box, and saves straight away as there's no typing to wait for. */
  toggleTask(rel: string, line: number): Promise<boolean> {
    const entry = this.entries.get(rel);
    if (entry?.state.status !== 'ready') return Promise.resolve(false);
    const text = toggleTask(entry.state.text, line);
    if (text === entry.state.text) return Promise.resolve(true);
    this.set(entry, { text, dirty: text !== entry.disk });
    return this.save(rel);
  }

  /** Sets a property's value, and saves straight away as there's no typing to wait for. */
  setProperty(rel: string, index: number, value: PropertyValue): Promise<boolean> {
    const entry = this.entries.get(rel);
    if (entry?.state.status !== 'ready') return Promise.resolve(false);
    const text = setProperty(entry.state.text, index, value);
    if (text === entry.state.text) return Promise.resolve(true);
    this.set(entry, { text, dirty: text !== entry.disk });
    return this.save(rel);
  }

  /** Writes the note if it needs it. Resolves true if what's on screen is on disk. */
  save(rel: string): Promise<boolean> {
    const entry = this.entries.get(rel);
    if (!entry) return Promise.resolve(true);
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    // It goes out when the move has finished.
    if (entry.held) return Promise.resolve(false);
    if (entry.saving) {
      // One at a time; whatever was typed during this save goes out after it.
      return entry.saving.then(() => this.save(rel));
    }
    if (!entry.state.dirty) return Promise.resolve(true);
    if (entry.state.conflict) return Promise.resolve(false);
    entry.saving = this.write(rel, entry).finally(() => {
      entry.saving = null;
    });
    return entry.saving;
  }

  private async write(rel: string, entry: Entry): Promise<boolean> {
    const path = this.absolute(rel);
    const text = entry.state.text;
    this.set(entry, { saving: true, saveError: null });
    try {
      const stat = await this.io.stat(path);
      if (!stat && !entry.overrule) {
        this.set(entry, { saving: false, conflict: { kind: 'deleted' } });
        return false;
      }
      if (stat && !entry.overrule) {
        // Mtimes only have whole seconds, so the bytes are what's compared.
        const decoded = decodeNote(await this.io.read(path));
        if (decoded?.text !== entry.disk) {
          if (decoded?.text === text) {
            entry.disk = text;
            entry.baseline = stat;
            this.set(entry, { saving: false, dirty: false });
            return true;
          }
          entry.baseline = stat;
          this.set(entry, {
            saving: false,
            conflict: { kind: 'changed', diskText: decoded?.text ?? null },
          });
          return false;
        }
      }
      await this.io.write(path, encodeNote(text, entry));
      const after = await this.io.stat(path);
      entry.disk = text;
      entry.baseline = after;
      entry.overrule = false;
      const dirty = entry.state.text !== text;
      this.set(entry, { saving: false, dirty });
      if (after) this.hooks.onRead?.(rel, text, after);
      if (dirty) this.schedule(rel, entry);
      return !dirty;
    } catch (error) {
      this.set(entry, { saving: false, saveError: messageOf(error) });
      return false;
    }
  }

  /** Settles a clash with the disk: keep what's typed, or take what's there. */
  async resolveConflict(rel: string, choice: 'mine' | 'disk'): Promise<boolean> {
    const entry = this.entries.get(rel);
    const conflict = entry?.state.conflict;
    if (!entry || !conflict) return true;
    if (choice === 'mine') {
      entry.overrule = true;
      this.set(entry, { conflict: null, dirty: true });
      return this.save(rel);
    }
    if (conflict.kind === 'deleted') return false;
    const text = conflict.diskText;
    if (text === null) {
      // What's there can't be shown as text; nothing to switch to but closing.
      return false;
    }
    entry.disk = text;
    this.set(entry, { text, dirty: false, conflict: null, saveError: null });
    return true;
  }

  /** Saves everything that needs it. Resolves true if nothing is left unsaved. */
  async flushAll(): Promise<boolean> {
    const results: boolean[] = [];
    for (const rel of [...this.entries.keys()]) results.push(await this.save(rel));
    return results.every(Boolean);
  }

  hasUnsaved(): boolean {
    return [...this.entries.values()].some((entry) => entry.state.dirty);
  }

  /** What stays the same about a note while it's open, whatever it gets called. */
  idOf(rel: string): number | null {
    return this.entries.get(rel)?.id ?? null;
  }

  /** Whether a save has really gone wrong, for one note or any, rather than typing having gone on. */
  hasTrouble(rel?: string): boolean {
    const entries = rel === undefined ? [...this.entries.values()] : [this.entries.get(rel)];
    return entries.some((entry) => Boolean(entry?.state.conflict ?? entry?.state.saveError));
  }

  /**
   * Keeps a note, or a folder's notes, away from the disk while their files move: a save
   * landing now would bring the old path back, or find it gone and call the note deleted.
   * What's typed meanwhile waits in memory, and the function handed back lets it go out.
   */
  async holdSaves(rel: string): Promise<() => void> {
    const inside = `${rel}/`;
    const held = [...this.entries]
      .filter(([path]) => path === rel || path.startsWith(inside))
      .map(([, entry]) => entry);
    for (const entry of held) entry.held = true;
    await Promise.all(held.flatMap((entry) => entry.saving ?? []));
    return () => {
      for (const [path, entry] of this.entries) {
        if (!held.includes(entry)) continue;
        entry.held = false;
        if (entry.state.dirty) this.schedule(path, entry);
      }
    };
  }

  /** After a note, or a folder holding notes, has moved: they carry on under the new name. */
  rename(from: string, to: string): void {
    const inside = `${from}/`;
    for (const [rel, entry] of [...this.entries]) {
      if (rel !== from && !rel.startsWith(inside)) continue;
      const moved = rel === from ? to : `${to}/${rel.slice(inside.length)}`;
      this.entries.delete(rel);
      this.entries.set(moved, entry);
      this.movedTo.set(rel, moved);
      if (entry.timer) {
        clearTimeout(entry.timer);
        this.schedule(moved, entry);
      }
      for (const listener of entry.listeners) listener();
    }
  }

  /** Forgets a note nothing shows now; anything unsaved stays until it's written. */
  release(rel: string): void {
    const entry = this.entries.get(rel);
    if (!entry || entry.listeners.size) return;
    void this.save(rel).then((saved) => {
      if (saved && !entry.listeners.size && this.entries.get(rel) === entry) {
        this.entries.delete(rel);
      }
    });
  }

  dispose(): void {
    this.unsubscribe();
    if (this.checkTimer) clearTimeout(this.checkTimer);
    for (const entry of this.entries.values()) if (entry.timer) clearTimeout(entry.timer);
  }

  /* ---------------------------------------------------- other people's edits */

  private onChange(changes: IoChanges): void {
    const ids = new Set(changes.files);
    const dirs = new Set(changes.dirs);
    for (const [rel, entry] of this.entries) {
      const dir = folderOf(rel);
      const parent = dir ? this.absolute(dir) : this.root;
      if (dirs.has(parent) || (entry.baseline && ids.has(entry.baseline.id))) {
        this.pendingChecks.add(rel);
      }
    }
    if (!this.pendingChecks.size) return;
    if (this.checkTimer) clearTimeout(this.checkTimer);
    this.checkTimer = setTimeout(() => {
      this.checkTimer = null;
      const pending = [...this.pendingChecks];
      this.pendingChecks.clear();
      for (const rel of pending) void this.check(rel);
    }, CHECK_AFTER_MS);
  }

  /** Compares a note with the disk after hearing it may have changed. */
  async check(rel: string): Promise<void> {
    const entry = this.entries.get(rel);
    if (!entry || entry.saving || entry.loading || entry.held) return;
    const ticket = ++entry.checks;
    const stale = () =>
      ticket !== entry.checks ||
      entry.saving !== null ||
      entry.held ||
      this.entries.get(rel) !== entry;
    const path = this.absolute(rel);
    try {
      const stat = await this.io.stat(path);
      if (stale()) return;
      if (!stat) {
        if (entry.baseline && !entry.state.conflict) {
          this.set(entry, { conflict: { kind: 'deleted' } });
        }
        return;
      }
      if (same(stat, entry.baseline) && entry.state.conflict?.kind !== 'deleted') return;

      const bytes = stat.size > MAX_OPEN_BYTES ? null : await this.io.read(path);
      if (stale()) return;
      const decoded = bytes && decodeNote(bytes);
      if (!entry.state.dirty && bytes && entry.state.status !== 'loading') {
        this.adoptBytes(rel, entry, bytes, stat);
        return;
      }
      entry.baseline = stat;
      if (decoded?.text === entry.disk) {
        if (entry.state.conflict?.kind === 'deleted') this.set(entry, { conflict: null });
        return;
      }
      if (decoded?.text === entry.state.text) {
        entry.disk = decoded.text;
        this.set(entry, { dirty: false, conflict: null });
        return;
      }
      this.set(entry, { conflict: { kind: 'changed', diskText: decoded?.text ?? null } });
    } catch {
      // It'll be looked at again at the next save, which compares for itself.
    }
  }
}
