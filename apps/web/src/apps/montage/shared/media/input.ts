/**
 * Media files opened for decoding. Files stay in the Linux filesystem and
 * Mediabunny reads them in byte ranges, so a long video never has to fit
 * in memory. Each path is opened once and shared by everything reading it.
 */
import { ALL_FORMATS, CustomSource, Input } from 'mediabunny';

import { fs } from '@/system/fs';

const inputs = new Map<string, Promise<Input>>();

/** Keeps a little of each file around, since decoders jump back and forth. */
const CACHE_BYTES = 16 * 1024 * 1024;

async function open(path: string): Promise<Input> {
  const entry = await fs.stat(path);
  if (!entry) throw new Error(`${path} can't be found.`);
  const source = new CustomSource({
    getSize: () => entry.size,
    read: (start, end) => fs.readRange(path, start, end - start),
    prefetchProfile: 'fileSystem',
    maxCacheSize: CACHE_BYTES,
  });
  return new Input({ formats: ALL_FORMATS, source });
}

/** The open input for a media file. */
export function getInput(path: string): Promise<Input> {
  let input = inputs.get(path);
  if (!input) {
    input = open(path);
    inputs.set(path, input);
    input.catch(() => inputs.delete(path));
  }
  return input;
}

/** Closes a file, e.g. after it changed on disk; the next read reopens it. */
export function closeInput(path: string): void {
  const input = inputs.get(path);
  if (!input) return;
  inputs.delete(path);
  void input.then((i) => {
    i.dispose();
  });
}

export function closeAllInputs(): void {
  for (const path of [...inputs.keys()]) closeInput(path);
}
