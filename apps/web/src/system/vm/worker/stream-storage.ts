/**
 * Lets a machine read a film or a long mix without holding it in memory. v86 fetches
 * a file's whole contents the first time anything reads it, which for 3 GB would take
 * the tab down. Videos and songs in a pack keep their type in their name, so reads of
 * those are answered from the server a piece at a time.
 */
import type { V86FileStorage } from './v86-internals';

const STREAMED = /\.(?:mkv|mp4|m4v|webm|mov|mp3|m4a|aac|flac|ogg|opus|wav)$/;

/** Machines read in small steps, so one fetch answers many reads. */
const BLOCK = 4 * 1024 * 1024;

/** Whether a file's contents, by the name it's stored under, are read in pieces. */
export const isStreamedContent = (name: string | undefined): name is string =>
  !!name && STREAMED.test(name);

export function streamVideos(storage: V86FileStorage): void {
  const readWhole = storage.read.bind(storage);
  let last: { key: string; data: Promise<Uint8Array> } | null = null;

  const block = (name: string, index: number): Promise<Uint8Array> => {
    const key = `${name}:${index}`;
    if (last?.key === key) return last.data;
    const start = index * BLOCK;
    const data = fetch(storage.baseurl + name, {
      headers: { Range: `bytes=${start}-${start + BLOCK - 1}` },
    }).then(async (response) => {
      if (response.status !== 206) throw new Error(`Could not read ${name}: ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    });
    last = { key, data };
    return data;
  };

  storage.read = async (name, offset, count, size) => {
    if (!isStreamedContent(name)) return readWhole(name, offset, count, size);
    const end = Math.min(offset + count, size);
    const result = new Uint8Array(Math.max(0, end - offset));
    let at = offset;
    while (at < end) {
      const index = Math.floor(at / BLOCK);
      const data = await block(name, index);
      const within = at - index * BLOCK;
      const piece = data.subarray(within, within + (end - at));
      if (!piece.length) break;
      result.set(piece, at - offset);
      at += piece.length;
    }
    return result;
  };
}
