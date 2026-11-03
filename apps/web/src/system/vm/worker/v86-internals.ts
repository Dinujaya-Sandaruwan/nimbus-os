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
  /** What the contents are stored under while they're not in memory. */
  sha256sum?: string;
}

/** Where v86 keeps the contents of files that come from a tree (browser/filestorage.js). */
export interface V86FileStorage {
  /** Always ends with a slash. */
  baseurl: string;
  read(name: string, offset: number, count: number, size: number): Promise<Uint8Array | null>;
}

/**
 * A file or folder in v86's tree format: name, size, mtime, mode, uid, gid,
 * then the children of a folder, the content name of a file or a link's target.
 */
export type V86TreeNode = [
  name: string,
  size: number,
  mtime: number,
  mode: number,
  uid: number,
  gid: number,
  target: string | V86TreeNode[],
];

/** v86's in-memory 9p filesystem (lib/filesystem.js). */
export interface V86FileSystem {
  storage: V86FileStorage;
  /** Bytes of file contents, which statfs reports; LoadRecursive doesn't count what it adds. */
  used_size: number;
  /** Adds a file, link or whole folder from the tree format; contents load when first read. */
  LoadRecursive(node: V86TreeNode, parentId: number): void;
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

/** A rectangle of the VGA output, ready to draw with putImageData. */
export interface V86ScreenLayer {
  image_data: ImageData;
  screen_x: number;
  screen_y: number;
  buffer_x: number;
  buffer_y: number;
  buffer_width: number;
  buffer_height: number;
}

/**
 * The screen adapter the VGA device draws through. Without a DOM container
 * v86 installs one whose methods do nothing; the display replaces them.
 */
export interface V86ScreenAdapter {
  set_mode(graphical: boolean): void;
  set_size_graphical(
    width: number,
    height: number,
    bufferWidth: number,
    bufferHeight: number,
  ): void;
  update_buffer(layers: V86ScreenLayer[]): void;
}

/** v86's VGA device (src/vga.js). */
export interface V86Vga {
  graphical_mode: boolean;
  svga_enabled: boolean;
  svga_width: number;
  svga_height: number;
  vga_memory_size: number;
  /** Renders what changed since the last call through the screen adapter. */
  screen_fill_buffer(): void;
  /** Marks the whole screen as changed. */
  complete_redraw(): void;
}

/** v86's VMware backdoor device (src/vmware.js), which carries the absolute pointer. */
export interface V86VMware {
  /** The guest reads absolute pointer positions. */
  absolute: boolean;
}

/** A virtio queue (src/virtio.js): the ring of requests the guest hands a device. */
export interface V86VirtQueue {
  enabled: boolean;
  used_addr: number;
  /** Index of the next request the device will take from the ring. */
  avail_last_idx: number;
  /** Replies written but not yet published to the guest. */
  num_staged_replies: number;
  /** Index of the next reply the device will publish (read from guest memory). */
  used_get_idx(): number;
}

/** v86's virtio 9p device (lib/9p.js), which serves the root filesystem. */
export interface V86Virtio9p {
  virtqueue: V86VirtQueue;
}

export type V86Emulator = V86 & {
  fs9p?: V86FileSystem;
  network_adapter?: V86NetworkAdapter;
  bus: V86Bus;
  screen_adapter: V86ScreenAdapter;
  v86?: { cpu: { devices: { vga?: V86Vga; vmware?: V86VMware; virtio_9p?: V86Virtio9p } } };
  serial_send_bytes(serial: number, data: Uint8Array): void;
};
