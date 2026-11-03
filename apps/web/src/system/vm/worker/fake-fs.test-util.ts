/** A minimal in-memory stand-in for v86's filesystem, for unit tests. */
import type { V86FileSystem, V86Inode, V86TreeNode } from './v86-internals';

const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;
const S_IFLNK = 0o120000;

export function createFakeFs(): V86FileSystem & { data: Map<number, Uint8Array> } {
  const inodes: V86Inode[] = [];
  const data = new Map<number, Uint8Array>();
  const parents = new Map<number, number>();

  const make = (mode: number, uid = 0, gid = 0): number => {
    inodes.push({
      mode,
      size: 0,
      uid,
      gid,
      mtime: 0,
      ctime: 0,
      atime: 0,
      nlinks: 0,
      symlink: '',
      direntries: new Map(),
    });
    return inodes.length - 1;
  };
  const link = (parent: number, id: number, name: string) => {
    const dir = inodes[parent];
    if (!dir) throw new Error('no parent');
    dir.direntries.set(name, id);
    const inode = inodes[id];
    if (inode) inode.nlinks++;
    if (inode && (inode.mode & 0o170000) === S_IFDIR) {
      inode.direntries.set('.', id);
      inode.direntries.set('..', parent);
      parents.set(id, parent);
    }
  };

  const root = make(S_IFDIR | 0o755);
  inodes[root]?.direntries.set('.', root);
  inodes[root]?.direntries.set('..', root);

  const fs = {
    data,
    used_size: 0,
    storage: { baseurl: 'http://host/images/rootfs/', read: () => Promise.resolve(null) },
    LoadRecursive(node: V86TreeNode, parent: number) {
      const [name, size, mtime, mode, uid, gid, target] = node;
      const id = make(mode, uid, gid);
      const inode = fs.GetInode(id);
      inode.size = size;
      inode.mtime = mtime;
      if (typeof target === 'string' && (mode & 0o170000) === S_IFLNK) inode.symlink = target;
      else if (typeof target === 'string') inode.sha256sum = target;
      link(parent, id, name);
      if (Array.isArray(target)) for (const child of target) fs.LoadRecursive(child, id);
    },
    SearchPath: () => ({ id: -1, parentid: -1, name: '', forward_path: null }),
    GetInode: (id: number) => {
      const inode = inodes[id];
      if (!inode) throw new Error(`bad inode ${id}`);
      return inode;
    },
    GetFullPath(id: number) {
      const names: string[] = [];
      let current = id;
      while (current !== 0) {
        const parent = parents.get(current) ?? 0;
        const name =
          [...(inodes[parent]?.direntries ?? [])].find(
            ([n, i]) => i === current && n !== '.' && n !== '..',
          )?.[0] ?? '';
        names.unshift(name);
        current = parent;
      }
      return names.join('/');
    },
    Read: (id: number, offset: number, count: number) =>
      Promise.resolve(data.get(id)?.slice(offset, offset + count) ?? null),
    async Write(id: number, offset: number, count: number, buffer: Uint8Array) {
      const current = data.get(id) ?? new Uint8Array(0);
      const next = new Uint8Array(Math.max(current.length, offset + count));
      next.set(current);
      next.set(buffer.subarray(0, count), offset);
      data.set(id, next);
      fs.GetInode(id).size = Math.max(fs.GetInode(id).size, offset + count);
      await Promise.resolve();
    },
    async ChangeSize(id: number, size: number) {
      const next = new Uint8Array(size);
      next.set((data.get(id) ?? new Uint8Array(0)).subarray(0, size));
      data.set(id, next);
      fs.GetInode(id).size = size;
      await Promise.resolve();
    },
    CreateFile(name: string, parent: number) {
      const p = fs.GetInode(parent);
      const id = make(S_IFREG | (p.mode & 0o666), p.uid, p.gid);
      link(parent, id, name);
      return id;
    },
    async CreateBinaryFile(name: string, parent: number, buffer: Uint8Array) {
      const id = fs.CreateFile(name, parent);
      data.set(id, buffer.slice());
      fs.GetInode(id).size = buffer.length;
      return Promise.resolve(id);
    },
    CreateDirectory(name: string, parent: number) {
      const p = fs.GetInode(parent);
      const id = make(S_IFDIR | (p.mode & 0o777), p.uid, p.gid);
      link(parent, id, name);
      return id;
    },
    CreateSymlink(name: string, parent: number, target: string) {
      const id = make(S_IFLNK | 0o777);
      fs.GetInode(id).symlink = target;
      link(parent, id, name);
      return id;
    },
    async Rename(oldDir: number, oldName: string, newDir: number, newName: string) {
      const id = fs.GetInode(oldDir).direntries.get(oldName);
      if (id === undefined) return -2;
      fs.GetInode(oldDir).direntries.delete(oldName);
      fs.GetInode(id).nlinks--;
      link(newDir, id, newName);
      return Promise.resolve(0);
    },
    Unlink(parent: number, name: string) {
      const id = fs.GetInode(parent).direntries.get(name);
      if (id === undefined) return -2;
      const inode = fs.GetInode(id);
      if ((inode.mode & 0o170000) === S_IFDIR && inode.direntries.size > 2) return -39;
      fs.GetInode(parent).direntries.delete(name);
      inode.nlinks--;
      return 0;
    },
    Link(parent: number, target: number, name: string) {
      link(parent, target, name);
      return 0;
    },
    async DeleteData(id: number) {
      data.delete(id);
      fs.GetInode(id).size = 0;
      await Promise.resolve();
    },
    NotifyListeners: () => undefined,
  };
  return fs;
}
