/**
 * Adds a tree of files to a machine that's already running, without touching
 * anything already there. A file's contents are only fetched when something
 * first reads it, so this is cheap however big the tree is.
 */
import type { V86FileSystem, V86TreeNode } from './v86-internals';

const S_IFMT = 0o170000;
const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;

const isFolder = (mode: number) => (mode & S_IFMT) === S_IFDIR;

/** Bytes of file contents in a node and everything below it. */
function bytesIn(node: V86TreeNode): number {
  if (isFolder(node[3])) {
    return (node[6] as V86TreeNode[]).reduce((sum, child) => sum + bytesIn(child), 0);
  }
  return (node[3] & S_IFMT) === S_IFREG ? node[1] : 0;
}

/**
 * Adds what's missing under a folder and returns how many entries that was
 * (a new folder counts once, whatever it holds). Folders that exist are merged;
 * anything else that exists stays as it is, so the owner's files always win.
 */
export function mergeTree(fs: V86FileSystem, parentId: number, nodes: V86TreeNode[]): number {
  const parent = fs.GetInode(parentId);
  let added = 0;
  for (const node of nodes) {
    const name = node[0];
    const existing = parent.direntries.get(name);
    if (existing === undefined) {
      fs.LoadRecursive(node, parentId);
      fs.used_size += bytesIn(node);
      added++;
    } else if (isFolder(node[3]) && isFolder(fs.GetInode(existing).mode)) {
      added += mergeTree(fs, existing, node[6] as V86TreeNode[]);
    }
  }
  return added;
}

/** Fetches a tree file, gzipped or not; a server may already have unpacked it. */
export async function fetchTree(url: string): Promise<V86TreeNode[]> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
  const data = await response.arrayBuffer();
  const start = new Uint8Array(data, 0, 2);
  const gzipped = start[0] === 0x1f && start[1] === 0x8b;
  const unpacked = gzipped
    ? new Response(new Response(data).body?.pipeThrough(new DecompressionStream('gzip')))
    : new Response(data);
  const text = await unpacked.text();
  return (JSON.parse(text) as { fsroot: V86TreeNode[] }).fsroot;
}

/** The pack's version as published next to it. Null when this deployment has no pack. */
export async function fetchPackVersion(url: string): Promise<string | null> {
  const response = await fetch(url, { cache: 'no-cache' }).catch(() => null);
  if (!response?.ok) return null;
  // A single-page server answers anything with the app's HTML, so check its shape.
  const version = (await response.text()).trim();
  return /^[0-9a-f]{16}$/.test(version) ? version : null;
}

/** Merges nodes into a folder of the home folder, making it if needed. Returns entries added. */
function mergeIntoHome(
  fs: V86FileSystem,
  home: string,
  folder: string,
  nodes: V86TreeNode[],
): number {
  const { id } = fs.SearchPath(home);
  if (id === -1) throw new Error(`There is no ${home}`);
  const { uid, gid } = fs.GetInode(id);
  const now = Math.floor(Date.now() / 1000);
  return mergeTree(fs, id, [[folder, 0, now, 0o040755, uid, gid, nodes]]);
}

/** Makes a folder in the home folder if it isn't there, and says whether it wasn't. */
export function ensureHomeFolder(fs: V86FileSystem, home: string, folder: string): boolean {
  return mergeIntoHome(fs, home, folder, []) > 0;
}

/**
 * Merges the pack published at `base` into a folder of the home folder, unless
 * `installed` is the version already there. Resolves to the version now there,
 * or null when nothing changed, which includes a deployment without this pack.
 */
export async function installPack(
  fs: V86FileSystem,
  {
    base,
    home,
    folder,
    installed,
  }: { base: string; home: string; folder: string; installed: string },
): Promise<string | null> {
  const version = await fetchPackVersion(new URL('version.txt', base).href);
  if (!version || version === installed) return null;
  const nodes = await fetchTree(new URL(`index.json.gz?v=${version}`, base).href);
  mergeIntoHome(fs, home, folder, nodes);
  return version;
}

/** Top-level folders of the image that a package installs into. */
const SYSTEM_FOLDERS = new Set(['bin', 'etc', 'lib', 'sbin', 'usr']);

/** The part of an image worth bringing to a machine created from an older one. */
export function systemFolders(nodes: V86TreeNode[]): V86TreeNode[] {
  return nodes.filter((node) => SYSTEM_FOLDERS.has(node[0]));
}
