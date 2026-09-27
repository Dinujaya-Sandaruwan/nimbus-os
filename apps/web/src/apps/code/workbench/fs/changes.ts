/**
 * Turns the desktop's change notifications (folders whose entries changed,
 * inodes whose contents changed) into VS Code's per-file added / updated /
 * deleted events, by remembering what the workbench has seen.
 */
import type { FileEntry, FsChanges } from '@/system/fs';

export type ChangeKind = 'added' | 'updated' | 'deleted';

export interface PathChange {
  kind: ChangeKind;
  path: string;
}

type Listing = Map<string, number>;

function childPath(dir: string, name: string): string {
  return dir === '/' ? `/${name}` : `${dir}/${name}`;
}

export class ChangeTracker {
  /** Folders the workbench has listed: entry name → inode. */
  private readonly listings = new Map<string, Listing>();
  /** Paths the workbench has seen for each inode. */
  private readonly paths = new Map<number, Set<string>>();

  constructor(private readonly list: (dir: string) => Promise<FileEntry[]>) {}

  /** Records a file or folder the workbench has looked at. */
  seen(entry: Pick<FileEntry, 'id' | 'path'>): void {
    let set = this.paths.get(entry.id);
    if (!set) {
      set = new Set();
      this.paths.set(entry.id, set);
    }
    set.add(entry.path);
  }

  /** Records a folder's entries, as the workbench just read them. */
  listed(dir: string, entries: FileEntry[]): void {
    this.listings.set(dir, new Map(entries.map((entry) => [entry.name, entry.id])));
    for (const entry of entries) this.seen(entry);
  }

  /** The per-path changes behind a notification. */
  async resolve(changes: FsChanges): Promise<PathChange[]> {
    const result: PathChange[] = [];
    for (const dir of changes.dirs) {
      const before = this.listings.get(dir);
      if (!before) continue;
      let entries: FileEntry[];
      try {
        entries = await this.list(dir);
      } catch {
        // The folder itself went away.
        this.forget(dir);
        result.push({ kind: 'deleted', path: dir });
        continue;
      }
      const after: Listing = new Map(entries.map((entry) => [entry.name, entry.id]));
      for (const [name, id] of before) {
        const now = after.get(name);
        if (now === undefined) {
          const path = childPath(dir, name);
          this.forget(path);
          result.push({ kind: 'deleted', path });
        } else if (now !== id) {
          // Replaced, e.g. by a rename over it or an editor's atomic save.
          result.push({ kind: 'updated', path: childPath(dir, name) });
        }
      }
      for (const [name] of after) {
        if (!before.has(name)) result.push({ kind: 'added', path: childPath(dir, name) });
      }
      this.listed(dir, entries);
    }
    for (const id of changes.files) {
      for (const path of this.paths.get(id) ?? []) {
        if (!result.some((change) => change.path === path)) {
          result.push({ kind: 'updated', path });
        }
      }
    }
    return result;
  }

  /** Drops what is known about a path and everything under it. */
  private forget(path: string): void {
    const prefix = `${path}/`;
    for (const dir of [...this.listings.keys()]) {
      if (dir === path || dir.startsWith(prefix)) this.listings.delete(dir);
    }
    for (const [id, set] of this.paths) {
      for (const seen of [...set]) {
        if (seen === path || seen.startsWith(prefix)) set.delete(seen);
      }
      if (set.size === 0) this.paths.delete(id);
    }
  }
}
