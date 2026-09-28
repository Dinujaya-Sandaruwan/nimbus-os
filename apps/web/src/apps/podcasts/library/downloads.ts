/**
 * Downloading episodes into the home folder (`~/Podcasts/<Show>/` by
 * default) so they play offline. The machine's file system writes whole
 * files, so each episode is gathered in memory and written once it is in.
 */
import { create } from 'zustand';

import { fs } from '@/system/fs';
import { extension, join, uniqueName } from '@/system/fs/paths';
import { fetchRemote, RemoteError } from '@/system/network/remote';

import { forgetDownload, setDownload, useLibrary, type EpisodeRef } from './store';

export type DownloadStatus = 'queued' | 'downloading' | 'saving' | 'failed';

export interface ActiveDownload {
  ref: EpisodeRef;
  status: DownloadStatus;
  /** Bytes received so far. */
  received: number;
  /** Bytes expected, when the site says. */
  total?: number;
  error?: string;
}

interface DownloadsState {
  active: Record<string, ActiveDownload>;
}

/** Downloads in progress, queued or failed, by episode key. */
export const useDownloads = create<DownloadsState>()(() => ({ active: {} }));

const CONCURRENCY = 2;
/** How often progress is reported while bytes arrive (ms). */
const PROGRESS_EVERY = 250;
const MAX_NAME = 120;

const controllers = new Map<string, AbortController>();
const waiting: string[] = [];
const running = new Set<string>();

function patch(key: string, change: Partial<ActiveDownload>): void {
  useDownloads.setState((state) => {
    const current = state.active[key];
    return current ? { active: { ...state.active, [key]: { ...current, ...change } } } : state;
  });
}

function drop(key: string): void {
  useDownloads.setState((state) => {
    const { [key]: _gone, ...rest } = state.active;
    return { active: rest };
  });
}

/** A file or folder name made safe for the file system from a title. */
export function safeName(title: string, fallback = 'Untitled'): string {
  const cleaned = title
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f/\\:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, MAX_NAME)
    .trim();
  return cleaned || fallback;
}

const TYPE_EXTENSIONS: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/flac': 'flac',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

/** The extension to save an episode with: from its address, else its type. */
export function extensionFor(url: string, type: string | null): string {
  let fromUrl = '';
  try {
    fromUrl = extension(new URL(url).pathname).toLowerCase();
  } catch {
    // Not a URL; fall back to the type.
  }
  if (/^[a-z0-9]{2,4}$/.test(fromUrl)) return fromUrl;
  const mime = (type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  return TYPE_EXTENSIONS[mime] ?? 'mp3';
}

/** Makes `path` and any missing folders above it, one level at a time. */
export async function ensureFolder(path: string): Promise<void> {
  let current = '';
  for (const part of path.split('/').filter(Boolean)) {
    current += `/${part}`;
    const entry = await fs.stat(current);
    if (!entry) await fs.mkdir(current);
    else if (entry.type !== 'directory') throw new Error(`${current} is a file, not a folder.`);
  }
}

/** The folder downloads go into, in the home folder. */
export function podcastsFolder(): string {
  return join(fs.home(), useLibrary.getState().settings.downloadFolder || 'Podcasts');
}

/** The folder a show's downloads go into. */
export function showFolder(showTitle: string): string {
  return join(podcastsFolder(), safeName(showTitle, 'Podcast'));
}

async function readAll(key: string, response: Response): Promise<Uint8Array> {
  const length = Number(response.headers.get('content-length'));
  const total = Number.isFinite(length) && length > 0 ? length : undefined;
  patch(key, { status: 'downloading', received: 0, ...(total ? { total } : {}) });
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    patch(key, { received: bytes.length });
    return bytes;
  }
  const chunks: Uint8Array[] = [];
  let received = 0;
  let reported = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    const now = Date.now();
    if (now - reported >= PROGRESS_EVERY) {
      reported = now;
      patch(key, { received });
    }
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  patch(key, { received });
  return bytes;
}

async function run(key: string): Promise<void> {
  const item = useDownloads.getState().active[key];
  const audio = item?.ref.episode.audio;
  if (!item || !audio) return;
  const controller = new AbortController();
  controllers.set(key, controller);
  // Checked after each wait, since cancelling can happen during any of them.
  const cancelled = () => controller.signal.aborted;
  try {
    const { response } = await fetchRemote(audio.url, { signal: controller.signal });
    if (!response.ok) {
      throw new RemoteError(`The episode’s site answered ${response.status}.`, response.status);
    }
    const bytes = await readAll(key, response);
    if (cancelled()) return;
    patch(key, { status: 'saving' });

    const folder = showFolder(item.ref.show.title);
    await ensureFolder(folder);
    const taken = (await fs.list(folder)).map((entry) => entry.name);
    const ext = extensionFor(audio.url, response.headers.get('content-type') ?? audio.type);
    const name = uniqueName(`${safeName(item.ref.episode.title, 'Episode')}.${ext}`, taken);
    const path = join(folder, name);
    const size = bytes.length;
    await fs.write(path, bytes);
    if (cancelled()) {
      await fs.remove(path).catch(() => undefined);
      return;
    }
    setDownload(item.ref, { path, size, added: Date.now() });
    drop(key);
  } catch (error) {
    if (cancelled()) return;
    patch(key, {
      status: 'failed',
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    controllers.delete(key);
  }
}

function pump(): void {
  while (running.size < CONCURRENCY && waiting.length > 0) {
    const key = waiting.shift();
    if (!key) break;
    running.add(key);
    void run(key).finally(() => {
      running.delete(key);
      pump();
    });
  }
}

/** Downloads an episode unless it is already downloaded or on its way. */
export function downloadEpisode(ref: EpisodeRef): void {
  if (!ref.episode.audio) return;
  if (useLibrary.getState().downloads[ref.key]) return;
  const current = useDownloads.getState().active[ref.key];
  if (current && current.status !== 'failed') return;
  useDownloads.setState((state) => ({
    active: { ...state.active, [ref.key]: { ref, status: 'queued', received: 0 } },
  }));
  waiting.push(ref.key);
  pump();
}

/** Stops a download, or forgets a failed one. */
export function cancelDownload(key: string): void {
  const index = waiting.indexOf(key);
  if (index >= 0) waiting.splice(index, 1);
  controllers.get(key)?.abort();
  drop(key);
}

/** Deletes a downloaded episode's file and forgets it. */
export async function deleteDownload(key: string): Promise<void> {
  const record = useLibrary.getState().downloads[key];
  if (!record) return;
  try {
    await fs.remove(record.path);
  } catch (error) {
    // Already gone is fine.
    if (await fs.stat(record.path).catch(() => null)) throw error;
  }
  forgetDownload(key);
}

/** Forgets downloads whose files were moved or deleted outside the app. */
export async function verifyDownloads(): Promise<number> {
  let missing = 0;
  for (const [key, record] of Object.entries(useLibrary.getState().downloads)) {
    const entry = await fs.stat(record.path).catch(() => undefined);
    // Only forget files known to be gone, not ones that could not be checked.
    if (entry === null) {
      forgetDownload(key);
      missing++;
    }
  }
  return missing;
}

/** Stops every download (for tests). */
export function resetDownloads(): void {
  for (const controller of controllers.values()) controller.abort();
  controllers.clear();
  waiting.length = 0;
  running.clear();
  useDownloads.setState({ active: {} });
}
