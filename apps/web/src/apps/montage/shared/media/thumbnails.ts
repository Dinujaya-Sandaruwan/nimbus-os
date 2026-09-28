/**
 * Small pictures of media for the Project panel and the timeline: a frame
 * of a video at a given time, or a still image, scaled down. Pictures are
 * kept for reuse, and each file decodes one picture at a time so hover
 * scrubbing never piles up work.
 */
import { CanvasSink } from 'mediabunny';

import { fs } from '@/system/fs';
import { typeOfName } from '@/system/fs/types';
import { getInput } from './input';

/** Pictures kept at once; the oldest are dropped first. */
const MAX_PICTURES = 400;
/** Times closer than this share a picture. */
const TIME_STEP = 0.1;

const pictures = new Map<string, Promise<ImageBitmap | null>>();
const sinks = new Map<string, Promise<{ sink: CanvasSink; first: number } | null>>();
const queues = new Map<string, Promise<unknown>>();

function remember(key: string, picture: Promise<ImageBitmap | null>): Promise<ImageBitmap | null> {
  pictures.set(key, picture);
  if (pictures.size > MAX_PICTURES) {
    const oldest = pictures.keys().next().value;
    if (oldest !== undefined) pictures.delete(oldest);
  }
  picture.catch(() => pictures.delete(key));
  return picture;
}

/** Runs `task` after the file's earlier tasks, one at a time. */
function queued<T>(path: string, task: () => Promise<T>): Promise<T> {
  const run = (queues.get(path) ?? Promise.resolve()).then(task, task);
  queues.set(
    path,
    run.catch(() => undefined),
  );
  return run;
}

function sinkFor(path: string, width: number) {
  const key = `${path}|${String(width)}`;
  let sink = sinks.get(key);
  if (!sink) {
    sink = (async () => {
      const track = await (await getInput(path)).getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) return null;
      const height = Math.round(
        (width * (await track.getDisplayHeight())) / (await track.getDisplayWidth()),
      );
      return {
        sink: new CanvasSink(track, { width, height: Math.max(1, height), fit: 'fill' }),
        first: await track.getFirstTimestamp(),
      };
    })();
    sinks.set(key, sink);
    sink.catch(() => sinks.delete(key));
  }
  return sink;
}

async function videoFrame(path: string, time: number, width: number): Promise<ImageBitmap | null> {
  const entry = await sinkFor(path, width);
  if (!entry) return null;
  const wrapped = await entry.sink.getCanvas(Math.max(time, entry.first));
  return wrapped ? createImageBitmap(wrapped.canvas) : null;
}

async function stillImage(path: string, width: number): Promise<ImageBitmap> {
  const blob = new Blob([await fs.read(path)]);
  return createImageBitmap(blob, { resizeWidth: width, resizeQuality: 'medium' });
}

/**
 * A picture of the media at `path`, `width` pixels wide, showing the frame
 * at `time` seconds. Null for files without pictures, such as audio.
 */
export function getThumbnail(
  path: string,
  time: number,
  width: number,
): Promise<ImageBitmap | null> {
  const category = typeOfName(path).category;
  const step = category === 'image' ? 0 : Math.max(0, Math.round(time / TIME_STEP) * TIME_STEP);
  const key = `${path}|${String(width)}|${step.toFixed(1)}`;
  const known = pictures.get(key);
  if (known) {
    // Refresh its place so pictures in use aren't the first dropped.
    pictures.delete(key);
    pictures.set(key, known);
    return known;
  }
  if (category === 'audio') return Promise.resolve(null);
  return remember(
    key,
    queued(path, () =>
      category === 'image' ? stillImage(path, width) : videoFrame(path, step, width),
    ),
  );
}

/** Forgets a file's pictures, e.g. after it changed or was relinked. */
export function forgetThumbnails(path: string): void {
  for (const key of [...pictures.keys()]) if (key.startsWith(`${path}|`)) pictures.delete(key);
  for (const key of [...sinks.keys()]) if (key.startsWith(`${path}|`)) sinks.delete(key);
}
