/**
 * Direct access to the guest's root filesystem, which v86 serves over 9p
 * from memory in this worker. The desktop reads and writes exactly the
 * files Linux sees; the guest mounts the share with cache=mmap, so it
 * notices changes made here.
 *
 * Mutations run with the permissions of the desktop user and emit change
 * events, as do changes the guest makes, so views such as Files can
 * refresh live.
 */
import { isStreamedContent } from './stream-storage';
import type { V86FileSystem, V86Inode } from './v86-internals';

const S_IFMT = 0o170000;
const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;
const S_IFLNK = 0o120000;
const MAX_SYMLINKS = 16;

export type FileType = 'file' | 'directory' | 'symlink' | 'other';

export interface FileEntry {
  /** Inode number, stable for the lifetime of the file. */
  id: number;
  name: string;
  path: string;
  type: FileType;
  size: number;
  mode: number;
  uid: number;
  gid: number;
  /** Modification time in milliseconds since the epoch. */
  mtime: number;
  /** For symlinks: the link target and what it points to. */
  target?: string;
  targetType?: FileType;
}

export interface Credentials {
  uid: number;
  gids: number[];
}

/** Reading more than this at once would take the tab down on an ordinary computer. */
const MAX_WHOLE_READ = 512 * 1024 * 1024;

export class FsError extends Error {
  constructor(
    readonly code: 'ENOENT' | 'EEXIST' | 'EACCES' | 'ENOTDIR' | 'EISDIR' | 'ENOTEMPTY' | 'EINVAL',
    message: string,
  ) {
    super(message);
  }
}

function typeOf(mode: number): FileType {
  switch (mode & S_IFMT) {
    case S_IFDIR:
      return 'directory';
    case S_IFREG:
      return 'file';
    case S_IFLNK:
      return 'symlink';
    default:
      return 'other';
  }
}

export function normalize(path: string): string {
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return `/${parts.join('/')}`;
}

export function dirname(path: string): string {
  const normalized = normalize(path);
  const index = normalized.lastIndexOf('/');
  return index <= 0 ? '/' : normalized.slice(0, index);
}

export function basename(path: string): string {
  const normalized = normalize(path);
  return normalized.slice(normalized.lastIndexOf('/') + 1);
}

export function joinPath(dir: string, name: string): string {
  return normalize(`${dir}/${name}`);
}

export class FsBridge {
  constructor(private readonly fs: V86FileSystem) {}

  /* ------------------------------------------------------------ lookup */

  /** Inode id for a path, following symlinks in every component. */
  private resolve(path: string, followLast = true, depth = 0): number {
    if (depth > MAX_SYMLINKS) throw new FsError('EINVAL', 'Too many levels of symbolic links');
    const parts = normalize(path).split('/').filter(Boolean);
    let id = 0;
    let current = '/';
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i] ?? '';
      const inode = this.fs.GetInode(id);
      if ((inode.mode & S_IFMT) !== S_IFDIR)
        throw new FsError('ENOTDIR', `${current} is not a folder`);
      const child = inode.direntries.get(name);
      if (child === undefined)
        throw new FsError('ENOENT', `${joinPath(current, name)} does not exist`);
      const childInode = this.fs.GetInode(child);
      const last = i === parts.length - 1;
      if ((childInode.mode & S_IFMT) === S_IFLNK && (!last || followLast)) {
        const target = childInode.symlink.startsWith('/')
          ? childInode.symlink
          : joinPath(current, childInode.symlink);
        const rest = parts.slice(i + 1).join('/');
        return this.resolve(rest ? `${target}/${rest}` : target, followLast, depth + 1);
      }
      id = child;
      current = joinPath(current, name);
    }
    return id;
  }

  private tryResolve(path: string, followLast = true): number | null {
    try {
      return this.resolve(path, followLast);
    } catch {
      return null;
    }
  }

  private entry(id: number, name: string, path: string): FileEntry {
    const inode: V86Inode = this.fs.GetInode(id);
    const type = typeOf(inode.mode);
    const entry: FileEntry = {
      id,
      name,
      path,
      type,
      size: type === 'directory' ? inode.direntries.size - 2 : inode.size,
      mode: inode.mode,
      uid: inode.uid,
      gid: inode.gid,
      mtime: inode.mtime * 1000,
    };
    if (type === 'symlink') {
      entry.target = inode.symlink;
      const target = this.tryResolve(path);
      if (target !== null) entry.targetType = typeOf(this.fs.GetInode(target).mode);
    }
    return entry;
  }

  /* ------------------------------------------------------- permissions */

  private allowed(inode: V86Inode, who: Credentials, bit: 4 | 2 | 1): boolean {
    if (who.uid === 0) return true;
    if (inode.uid === who.uid) return (inode.mode & (bit << 6)) !== 0;
    if (who.gids.includes(inode.gid)) return (inode.mode & (bit << 3)) !== 0;
    return (inode.mode & bit) !== 0;
  }

  /** A file can only be reached through folders its reader may pass through, as in Linux. */
  private requireReachable(path: string, who: Credentials) {
    if (who.uid === 0) return;
    let current = '';
    for (const part of dirname(normalize(path)).split('/').filter(Boolean)) {
      current += `/${part}`;
      const id = this.tryResolve(current);
      if (id !== null && !this.allowed(this.fs.GetInode(id), who, 1)) {
        throw new FsError('EACCES', `You don’t have permission to open “${part}”.`);
      }
    }
  }

  private requireWritableDir(dirId: number, path: string, who: Credentials) {
    const inode = this.fs.GetInode(dirId);
    if ((inode.mode & S_IFMT) !== S_IFDIR) throw new FsError('ENOTDIR', `${path} is not a folder`);
    if (!this.allowed(inode, who, 2)) {
      throw new FsError(
        'EACCES',
        `You don’t have permission to change “${basename(path) || '/'}”.`,
      );
    }
  }

  /* ---------------------------------------------------------- reading */

  stat(path: string): FileEntry | null {
    const id = this.tryResolve(path, false);
    return id === null ? null : this.entry(id, basename(path), normalize(path));
  }

  list(path: string, who: Credentials): FileEntry[] {
    const dir = normalize(path);
    this.requireReachable(dir, who);
    const id = this.resolve(dir);
    const inode = this.fs.GetInode(id);
    if ((inode.mode & S_IFMT) !== S_IFDIR) throw new FsError('ENOTDIR', `${dir} is not a folder`);
    if (!this.allowed(inode, who, 4)) {
      throw new FsError(
        'EACCES',
        `You don’t have permission to see the contents of “${basename(dir)}”.`,
      );
    }
    const entries: FileEntry[] = [];
    for (const [name, child] of inode.direntries) {
      if (name === '.' || name === '..') continue;
      entries.push(this.entry(child, name, joinPath(dir, name)));
    }
    return entries;
  }

  /**
   * Reads a file, or `length` bytes of it from `offset` (clamped to the
   * file), so callers such as tag readers need not load large files whole.
   */
  async read(
    path: string,
    who: Credentials,
    range?: { offset: number; length: number },
  ): Promise<Uint8Array<ArrayBuffer>> {
    this.requireReachable(path, who);
    const id = this.resolve(path);
    const inode = this.fs.GetInode(id);
    if ((inode.mode & S_IFMT) === S_IFDIR) throw new FsError('EISDIR', `${path} is a folder`);
    if (!this.allowed(inode, who, 4)) {
      throw new FsError('EACCES', `You don’t have permission to open “${basename(path)}”.`);
    }
    if (!range && inode.size > MAX_WHOLE_READ && isStreamedContent(inode.sha256sum)) {
      throw new FsError('EINVAL', `“${basename(path)}” is too big to open all at once.`);
    }
    const offset = Math.min(Math.max(0, range?.offset ?? 0), inode.size);
    const length = Math.min(range ? Math.max(0, range.length) : inode.size, inode.size - offset);
    if (!length) return new Uint8Array(0);
    const data = await this.fs.Read(id, offset, length);
    return data ? data.slice(0, length) : new Uint8Array(0);
  }

  /**
   * Where a browser can play a film from, for someone allowed to read it. Null
   * for anything that isn't stored in pieces, which is read like any other file.
   */
  streamUrl(path: string, who: Credentials): string | null {
    this.requireReachable(path, who);
    const inode = this.fs.GetInode(this.resolve(path));
    if ((inode.mode & S_IFMT) === S_IFDIR || !this.allowed(inode, who, 4)) return null;
    if (!isStreamedContent(inode.sha256sum)) return null;
    return new URL(this.fs.storage.baseurl + inode.sha256sum, globalThis.location.href).href;
  }

  /* ---------------------------------------------------------- writing */

  async write(path: string, data: Uint8Array, who: Credentials): Promise<FileEntry> {
    const target = normalize(path);
    this.requireReachable(target, who);
    const existing = this.tryResolve(target);
    const now = Math.floor(Date.now() / 1000);
    if (existing !== null) {
      const inode = this.fs.GetInode(existing);
      if ((inode.mode & S_IFMT) === S_IFDIR) throw new FsError('EISDIR', `${target} is a folder`);
      if (!this.allowed(inode, who, 2)) {
        throw new FsError('EACCES', `You don’t have permission to change “${basename(target)}”.`);
      }
      // Reuse the inode: the guest may hold it open, and replacing it would
      // leave the old one unreachable.
      await this.fs.ChangeSize(existing, data.length);
      if (data.length) await this.fs.Write(existing, 0, data.length, data);
      inode.mtime = now;
      this.fs.NotifyListeners(existing, 'write');
      return this.entry(existing, basename(target), target);
    }
    const parentPath = dirname(target);
    const parent = this.resolve(parentPath);
    this.requireWritableDir(parent, parentPath, who);
    const id = await this.fs.CreateBinaryFile(basename(target), parent, data);
    const inode = this.fs.GetInode(id);
    inode.mtime = inode.ctime = inode.atime = now;
    if (who.uid !== 0) {
      inode.uid = who.uid;
      inode.gid = who.gids[0] ?? who.uid;
    }
    return this.entry(id, basename(target), target);
  }

  mkdir(path: string, who: Credentials): FileEntry {
    const target = normalize(path);
    this.requireReachable(target, who);
    if (this.tryResolve(target, false) !== null) {
      throw new FsError('EEXIST', `“${basename(target)}” already exists.`);
    }
    const parentPath = dirname(target);
    const parent = this.resolve(parentPath);
    this.requireWritableDir(parent, parentPath, who);
    const id = this.fs.CreateDirectory(basename(target), parent);
    const inode = this.fs.GetInode(id);
    inode.mtime = inode.ctime = inode.atime = Math.floor(Date.now() / 1000);
    inode.mode = S_IFDIR | 0o755;
    if (who.uid !== 0) {
      inode.uid = who.uid;
      inode.gid = who.gids[0] ?? who.uid;
    }
    return this.entry(id, basename(target), target);
  }

  async rename(from: string, to: string, who: Credentials): Promise<FileEntry> {
    const source = normalize(from);
    const target = normalize(to);
    this.requireReachable(source, who);
    this.requireReachable(target, who);
    if (target === source) return this.entry(this.resolve(source, false), basename(source), source);
    if (target.startsWith(`${source}/`)) {
      throw new FsError('EINVAL', `A folder can’t be moved into itself.`);
    }
    const oldDir = this.resolve(dirname(source));
    const newDir = this.resolve(dirname(target));
    this.requireWritableDir(oldDir, dirname(source), who);
    this.requireWritableDir(newDir, dirname(target), who);
    if (this.tryResolve(target, false) !== null) {
      throw new FsError('EEXIST', `“${basename(target)}” already exists.`);
    }
    const result = await this.fs.Rename(oldDir, basename(source), newDir, basename(target));
    if (result < 0) throw new FsError('EINVAL', `Couldn’t move “${basename(source)}”.`);
    return this.entry(this.resolve(target, false), basename(target), target);
  }

  /** Deletes a file, symlink or whole folder. */
  async remove(path: string, who: Credentials): Promise<void> {
    const target = normalize(path);
    if (target === '/') throw new FsError('EACCES', 'The root folder can’t be deleted.');
    this.requireReachable(target, who);
    const parent = this.resolve(dirname(target));
    this.requireWritableDir(parent, dirname(target), who);
    await this.removeRecursive(parent, basename(target), target, who);
  }

  private async removeRecursive(parentId: number, name: string, path: string, who: Credentials) {
    const id = this.fs.GetInode(parentId).direntries.get(name);
    if (id === undefined) throw new FsError('ENOENT', `${path} does not exist`);
    const inode = this.fs.GetInode(id);
    if ((inode.mode & S_IFMT) === S_IFDIR) {
      this.requireWritableDir(id, path, who);
      for (const child of [...inode.direntries.keys()]) {
        if (child === '.' || child === '..') continue;
        await this.removeRecursive(id, child, joinPath(path, child), who);
      }
    }
    const result = this.fs.Unlink(parentId, name);
    if (result < 0) throw new FsError('ENOTEMPTY', `Couldn’t delete “${name}”.`);
    // Free the contents unless something still links to the file.
    if ((inode.mode & S_IFMT) !== S_IFDIR && inode.nlinks === 0) await this.fs.DeleteData(id);
  }

  /** Copies a file or folder tree. */
  async copy(from: string, to: string, who: Credentials): Promise<FileEntry> {
    const source = normalize(from);
    const target = normalize(to);
    this.requireReachable(source, who);
    this.requireReachable(target, who);
    if (target.startsWith(`${source}/`))
      throw new FsError('EINVAL', 'A folder can’t be copied into itself.');
    if (this.tryResolve(target, false) !== null) {
      throw new FsError('EEXIST', `“${basename(target)}” already exists.`);
    }
    const id = this.resolve(source, false);
    const inode = this.fs.GetInode(id);
    const type = typeOf(inode.mode);
    if (type === 'directory') {
      this.mkdir(target, who);
      for (const name of inode.direntries.keys()) {
        if (name === '.' || name === '..') continue;
        await this.copy(joinPath(source, name), joinPath(target, name), who);
      }
    } else if (type === 'symlink') {
      const parent = this.resolve(dirname(target));
      this.requireWritableDir(parent, dirname(target), who);
      this.fs.CreateSymlink(basename(target), parent, inode.symlink);
    } else if (isStreamedContent(inode.sha256sum)) {
      // The copy shares the stored film: reading it would mean holding it in memory.
      if (!this.allowed(inode, who, 4)) {
        throw new FsError('EACCES', `You don’t have permission to open “${basename(source)}”.`);
      }
      const parent = this.resolve(dirname(target));
      this.requireWritableDir(parent, dirname(target), who);
      this.fs.LoadRecursive(
        [
          basename(target),
          inode.size,
          inode.mtime,
          inode.mode,
          who.uid,
          who.gids[0] ?? who.uid,
          inode.sha256sum,
        ],
        parent,
      );
    } else {
      await this.write(target, await this.read(source, who), who);
      const copyInode = this.fs.GetInode(this.resolve(target));
      copyInode.mode = (copyInode.mode & S_IFMT) | (inode.mode & 0o777);
    }
    return this.entry(this.resolve(target, false), basename(target), target);
  }

  /** Changes permission bits (owner or root only). */
  chmod(path: string, mode: number, who: Credentials): FileEntry {
    const target = normalize(path);
    const id = this.resolve(target);
    const inode = this.fs.GetInode(id);
    if (who.uid !== 0 && who.uid !== inode.uid) {
      throw new FsError(
        'EACCES',
        `Only the owner can change the permissions of “${basename(target)}”.`,
      );
    }
    inode.mode = (inode.mode & S_IFMT) | (mode & 0o7777);
    inode.ctime = Math.floor(Date.now() / 1000);
    return this.entry(id, basename(target), target);
  }

  /* ----------------------------------------------------------- search */

  /**
   * Finds files whose name contains every word of the query, walking the
   * tree breadth-first from `roots`. Hidden files, virtual trees and folders
   * the user may not open are skipped.
   */
  search(query: string, roots: string[], who: Credentials, limit = 50): FileEntry[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const results: FileEntry[] = [];
    const queue: [number, string][] = [];
    for (const root of roots) {
      const id = this.tryResolve(root);
      if (id !== null) queue.push([id, normalize(root)]);
    }
    const skip = new Set(['/proc', '/sys', '/dev', '/run']);
    let visited = 0;
    while (queue.length && results.length < limit && visited < 200_000) {
      const [id, path] = queue.shift() ?? [0, '/'];
      const inode = this.fs.GetInode(id);
      if (!this.allowed(inode, who, 4) || !this.allowed(inode, who, 1)) continue;
      for (const [name, child] of inode.direntries) {
        if (name === '.' || name === '..' || name.startsWith('.')) continue;
        visited++;
        const childPath = joinPath(path, name);
        const childInode = this.fs.GetInode(child);
        const lower = name.toLowerCase();
        if (words.every((word) => lower.includes(word))) {
          results.push(this.entry(child, name, childPath));
          if (results.length >= limit) break;
        }
        if ((childInode.mode & S_IFMT) === S_IFDIR && !skip.has(childPath))
          queue.push([child, childPath]);
      }
    }
    return results;
  }

  /** Total size of all regular files, in bytes. */
  usage(): number {
    let total = 0;
    const stack = [0];
    const seen = new Set<number>();
    while (stack.length) {
      const id = stack.pop() ?? 0;
      if (seen.has(id)) continue;
      seen.add(id);
      const inode = this.fs.GetInode(id);
      if ((inode.mode & S_IFMT) === S_IFREG) total += inode.size;
      else if ((inode.mode & S_IFMT) === S_IFDIR) {
        for (const [name, child] of inode.direntries) {
          if (name !== '.' && name !== '..') stack.push(child);
        }
      }
    }
    return total;
  }
}
