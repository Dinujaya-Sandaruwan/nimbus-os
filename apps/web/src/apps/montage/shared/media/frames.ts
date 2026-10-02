/**
 * Full-size pictures of media for the monitors and export. A reader follows
 * one clip: while playing it decodes frame after frame, a few ahead of the
 * playhead, and when the playhead jumps it seeks straight to the new frame;
 * frames just shown stay decoded for scrubbing back over. Each clip gets
 * its own reader, so two clips of one file can play at different times.
 */
import { CanvasSink, type WrappedCanvas } from 'mediabunny';

import { fs } from '@/system/fs';
import { getInput } from './input';
import { FrameReader } from './reader';

/** A picture to draw and how big it is. */
export interface Picture {
  image: HTMLCanvasElement | OffscreenCanvas | ImageBitmap;
  width: number;
  height: number;
}

/** Readers kept open at once; each holds a decoder and its kept frames. */
const MAX_READERS = 8;
/** Bytes of decoded pictures each reader keeps, which sets how many frames that is. */
const READER_BYTES = 48 * 1024 * 1024;
/** Frames kept per reader, whatever their size. */
const MIN_KEPT = 4;
const MAX_KEPT = 24;

type VideoReader = FrameReader<WrappedCanvas>;

const readers = new Map<string, Promise<VideoReader | null>>();

async function openReader(path: string, width: number): Promise<VideoReader | null> {
  const track = await (await getInput(path)).getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return null;
  const full = await track.getDisplayWidth();
  const scaled = Math.min(full, Math.max(16, Math.round(width)));
  const height = Math.max(1, Math.round((scaled * (await track.getDisplayHeight())) / full));
  // A fresh canvas per frame: kept frames must not be drawn over by later ones.
  const sink = new CanvasSink(track, { width: scaled, alpha: true, poolSize: 0 });
  const kept = Math.floor(READER_BYTES / (scaled * height * 4));
  const capacity = Math.min(MAX_KEPT, Math.max(MIN_KEPT, kept));
  const source = {
    frames: (start: number) => sink.canvases(start),
    frameAt: (time: number) => sink.getCanvas(time),
  };
  return new FrameReader(source, await track.getFirstTimestamp(), capacity, capacity >> 1);
}

function readerFor(key: string, path: string, width: number): Promise<VideoReader | null> {
  const id = `${path}|${String(Math.round(width))}|${key}`;
  let reader = readers.get(id);
  if (reader) {
    readers.delete(id);
    readers.set(id, reader);
    return reader;
  }
  reader = openReader(path, width);
  readers.set(id, reader);
  reader.catch(() => readers.delete(id));
  while (readers.size > MAX_READERS) {
    const [oldest] = readers;
    if (!oldest) break;
    readers.delete(oldest[0]);
    void oldest[1].then(
      (r) => r?.dispose(),
      () => undefined,
    );
  }
  return reader;
}

/**
 * The frame of the video at `path` showing at `time` seconds, at most
 * `width` pixels wide. `key` names who is reading (a clip), so each keeps
 * its own place in the file.
 */
export async function videoFrame(
  key: string,
  path: string,
  time: number,
  width: number,
): Promise<Picture | null> {
  const reader = await readerFor(key, path, width);
  const frame = await reader?.frameAt(time);
  if (!frame) return null;
  return { image: frame.canvas, width: frame.canvas.width, height: frame.canvas.height };
}

const stills = new Map<string, Promise<Picture>>();
const MAX_STILLS = 16;

/** A still image file, decoded once. */
export function stillFrame(path: string): Promise<Picture> {
  let still = stills.get(path);
  if (!still) {
    still = (async () => {
      const image = await createImageBitmap(new Blob([await fs.read(path)]));
      return { image, width: image.width, height: image.height };
    })();
    stills.set(path, still);
    still.catch(() => stills.delete(path));
    while (stills.size > MAX_STILLS) {
      const [oldest] = stills;
      if (!oldest) break;
      stills.delete(oldest[0]);
    }
  }
  return still;
}

/** Forgets a file's readers and pictures, e.g. after it changed on disk. */
export function forgetFrames(path: string): void {
  stills.delete(path);
  for (const [id, reader] of [...readers]) {
    if (!id.startsWith(`${path}|`)) continue;
    readers.delete(id);
    void reader.then(
      (r) => r?.dispose(),
      () => undefined,
    );
  }
}
