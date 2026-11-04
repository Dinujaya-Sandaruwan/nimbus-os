import type { VaultIo } from './types';

const AUDIO_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
};

const VIDEO_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
};

/**
 * The most a note will read into memory to play something, as with Quick Look in Files.
 * It's read when it nears the screen, unasked, so this is kept low: past it the note
 * shows a chip that opens the file in its own app.
 */
const MOST_BYTES = 64 * 1024 * 1024;

export type MediaKind = 'audio' | 'video';

const extensionOf = (path: string) => path.split('.').pop()?.toLowerCase() ?? '';

/** Whether a file is something to listen to or watch, going by its extension. */
export function mediaKind(path: string): MediaKind | null {
  const extension = extensionOf(path);
  if (extension in AUDIO_TYPES) return 'audio';
  if (extension in VIDEO_TYPES) return 'video';
  return null;
}

/** An address the browser can play from, and what to call when finished with it. */
export interface LoadedMedia {
  url: string;
  release: () => void;
}

const nothing = () => undefined;

/**
 * Gets a media file ready to play. A file kept outside memory has an address of its own and
 * costs nothing; anything else is read, within reason. Null means it can't be played here.
 */
export async function loadMedia(
  io: Pick<VaultIo, 'read'> & Partial<Pick<VaultIo, 'stat' | 'streamUrl'>>,
  path: string,
): Promise<LoadedMedia | null> {
  try {
    const direct = await io.streamUrl?.(path);
    if (direct) return { url: direct, release: nothing };
    const entry = await io.stat?.(path);
    if (entry && entry.size > MOST_BYTES) return null;
    const bytes = await io.read(path);
    const extension = extensionOf(path);
    const type = AUDIO_TYPES[extension] ?? VIDEO_TYPES[extension] ?? '';
    const url = URL.createObjectURL(new Blob([bytes.slice()], { type }));
    return { url, release: () => URL.revokeObjectURL(url) };
  } catch {
    return null;
  }
}
