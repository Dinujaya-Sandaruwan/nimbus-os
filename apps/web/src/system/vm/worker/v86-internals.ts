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
  symlink: string;
  direntries: Map<string, number>;
}

export interface V86FileSystem {
  SearchPath(path: string): {
    id: number;
    parentid: number;
    name: string;
    forward_path: string | null;
  };
  GetInode(id: number): V86Inode;
  Read(id: number, offset: number, count: number): Promise<Uint8Array | null>;
  NotifyListeners(id: number, action: string, info?: unknown): void;
}

export interface V86Bus {
  register(name: string, handler: (...args: unknown[]) => void, thisArg?: unknown): void;
  send(name: string, value?: unknown): void;
}

export type V86Emulator = V86 & {
  fs9p?: V86FileSystem;
  bus: V86Bus;
  serial_send_bytes(serial: number, data: Uint8Array): void;
};
