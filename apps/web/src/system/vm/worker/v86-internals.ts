/**
 * The parts of v86 we use that its public type definitions do not cover.
 * libv86 is built without property renaming, so these names are stable
 * for a pinned v86 version.
 */
import type { V86 } from 'v86';

export interface V86Inode {
  mode: number;
  size: number;
  uid: number;
  gid: number;
  mtime: number;
  ctime: number;
  atime: number;
  nlinks: number;
  symlink: string;
  direntries: Map<string, number>;
}

/** v86's in-memory 9p filesystem (lib/filesystem.js). */
export interface V86FileSystem {
  SearchPath(path: string): {
    id: number;
    parentid: number;
    name: string;
    forward_path: string | null;
  };
  GetInode(id: number): V86Inode;
  GetFullPath(id: number): string;
  Read(id: number, offset: number, count: number): Promise<Uint8Array | null>;
  Write(id: number, offset: number, count: number, buffer: Uint8Array): Promise<void>;
  ChangeSize(id: number, size: number): Promise<void>;
  CreateFile(name: string, parentId: number): number;
  CreateBinaryFile(name: string, parentId: number, buffer: Uint8Array): Promise<number>;
  CreateDirectory(name: string, parentId: number): number;
  CreateSymlink(name: string, parentId: number, target: string): number;
  Rename(oldDir: number, oldName: string, newDir: number, newName: string): Promise<number>;
  Unlink(parentId: number, name: string): number;
  Link(parentId: number, targetId: number, name: string): number;
  DeleteData(id: number): Promise<void>;
  NotifyListeners(id: number, action: string, info?: unknown): void;
}

export interface V86Bus {
  register(name: string, handler: (...args: unknown[]) => void, thisArg?: unknown): void;
  send(name: string, value?: unknown): void;
}

/** The network adapter v86 created from `net_device.relay_url`. */
export interface V86NetworkAdapter {
  /** Present for the Wisp adapter; v86 reconnects it after it closes. */
  wispws?: WebSocket | null;
}

export type V86Emulator = V86 & {
  fs9p?: V86FileSystem;
  network_adapter?: V86NetworkAdapter;
  bus: V86Bus;
  serial_send_bytes(serial: number, data: Uint8Array): void;
};
