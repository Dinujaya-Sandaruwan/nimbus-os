/**
 * Full-size pictures of media for the monitors and export. A reader follows
 * one clip: while playing it decodes frame after frame, and when the
 * playhead jumps it seeks straight to the new frame. Each clip gets its own
 * reader, so two clips of one file can play at different times.
 */
import { CanvasSink, type WrappedCanvas } from 'mediabunny';

import { fs } from '@/system/fs';
import { getInput } from './input';

/** A picture to draw and how big it is. */
export interface Picture {
  image: HTMLCanvasElement | OffscreenCanvas | ImageBitmap;
  width: number;
  height: number;
}

/** Jumps forward shorter than this decode through the frames in between rather than seek. */
const MAX_WALK = 1.5;
/** Readers kept open at once; each holds a decoder. */
const MAX_READERS = 8;
/** Canvases each reader cycles through; it holds at most two at a time. */
const POOL = 4;

class VideoReader {
  private current: WrappedCanvas | null = null;
  private ahead: WrappedCanvas | null = null;
  private frames: AsyncGenerator<WrappedCanvas, void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly sink: CanvasSink,
    private readonly first: number,
  ) {}

  /** The frame showing at `time` seconds; requests are answered in order. */
  frameAt(time: number): Promise<WrappedCanvas | null> {
    const run = this.queue.then(() => this.read(Math.max(time, this.first)));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async read(time: number): Promise<WrappedCanvas | null> {
    const shown = this.current;
    if (shown && time >= shown.timestamp && time < shown.timestamp + shown.duration) return shown;
    if (shown && time > shown.timestamp && time - shown.timestamp < MAX_WALK) {
      this.frames ??= this.sink.canvases(shown.timestamp + shown.duration / 2);
      for (;;) {
        const next = this.ahead ?? (await this.frames.next()).value ?? null;
        this.ahead = null;
        // The end of the file: keep showing its last frame.
        if (!next) return this.current;
        const current = this.current;
        if (current && next.timestamp <= current.timestamp) continue;
        if (next.timestamp > time + 1e-6) {
          this.ahead = next;
          return this.current;
        }
        this.current = next;
      }
    }
    this.close();
    this.current = await this.sink.getCanvas(time);
    return this.current;
  }

  close() {
    void this.frames?.return();
    this.frames = null;
    this.ahead = null;
  }
}

const readers = new Map<string, Promise<VideoReader | null>>();

async function openReader(path: string, width: number): Promise<VideoReader | null> {
  const track = await (await getInput(path)).getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return null;
  const full = await track.getDisplayWidth();
  const sink = new CanvasSink(track, {
    width: Math.min(full, Math.max(16, Math.round(width))),
    alpha: true,
    poolSize: POOL,
  });
  return new VideoReader(sink, await track.getFirstTimestamp());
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
      (r) => r?.close(),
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
      (r) => r?.close(),
      () => undefined,
    );
  }
}
