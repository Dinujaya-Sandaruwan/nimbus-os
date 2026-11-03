import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FileEntry } from '@/system/fs';

const files = new Map<string, Uint8Array>();
const readFile = (path: string) => {
  const data = files.get(path);
  return data ? Promise.resolve(data) : Promise.reject(new Error('no such file'));
};
const read = vi.fn(readFile);

vi.mock('@/system/fs', () => ({
  fs: {
    stat: (path: string) => Promise.resolve(files.has(path) ? { path } : null),
    read: (path: string) => read(path),
  },
}));

const pdfCover = vi.fn((_data: Uint8Array, _signal?: AbortSignal) =>
  Promise.resolve<Blob | null>(new Blob(['page'], { type: 'image/webp' })),
);
vi.mock('./pdf-cover', () => ({
  pdfCover: (data: Uint8Array, signal?: AbortSignal) => pdfCover(data, signal),
}));

import { coverUrl, MAX_EXTRACTED_FILE } from './covers';

let serial = 0;
const made = new Map<string, Blob>();

/** A book with a path of its own, so that tests don't share cached covers. */
function book(extension: string, size = 100): FileEntry {
  serial += 1;
  const name = `book ${serial}.${extension}`;
  return {
    name,
    path: `/home/ana/shelf/${name}`,
    type: 'file',
    mode: 0o644,
    size,
    mtime: 1000,
  } as FileEntry;
}

function epubWithCover(): Uint8Array {
  return zipSync({
    'META-INF/container.xml': strToU8(`<rootfile full-path="b.opf"/>`),
    'b.opf': strToU8(`<item id="c" href="c.png" media-type="image/png" properties="cover-image"/>`),
    'c.png': new Uint8Array([7, 7, 7]),
  });
}

const bytesOf = (url: string | null) => {
  const blob = url === null ? undefined : made.get(url);
  if (!blob) throw new Error('No cover was made');
  return blob;
};

beforeEach(() => {
  files.clear();
  made.clear();
  read.mockReset();
  read.mockImplementation(readFile);
  pdfCover.mockClear();
  URL.createObjectURL = vi.fn((blob: Blob) => {
    const url = `blob:${made.size}`;
    made.set(url, blob);
    return url;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('coverUrl', () => {
  it('uses the sidecar without touching the book', async () => {
    const entry = book('epub');
    files.set(`/home/ana/shelf/.covers/${entry.name}.webp`, new Uint8Array([1]));
    const cover = bytesOf(await coverUrl(entry));
    expect(cover.type).toBe('image/webp');
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalledWith(entry.path);
  });

  it('takes a cover out of an EPUB, and only reads the file once', async () => {
    const entry = book('epub');
    files.set(entry.path, epubWithCover());
    expect(bytesOf(await coverUrl(entry)).type).toBe('image/png');
    await coverUrl(entry);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('draws the first page of a PDF', async () => {
    const entry = book('pdf');
    files.set(entry.path, new Uint8Array([1]));
    expect(bytesOf(await coverUrl(entry)).type).toBe('image/webp');
    expect(pdfCover).toHaveBeenCalledTimes(1);
  });

  it('remembers a book that has no cover', async () => {
    const entry = book('epub');
    files.set(entry.path, new Uint8Array([9, 9]));
    expect(await coverUrl(entry)).toBeNull();
    expect(await coverUrl(entry)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('looks again when a read failed, since that says nothing about the book', async () => {
    const entry = book('epub');
    expect(await coverUrl(entry)).toBeNull();
    files.set(entry.path, epubWithCover());
    expect(await coverUrl(entry)).not.toBeNull();
  });

  it('does not download a book over the size limit', async () => {
    const entry = book('epub', MAX_EXTRACTED_FILE + 1);
    files.set(entry.path, epubWithCover());
    expect(await coverUrl(entry)).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('answers null for anything else', async () => {
    expect(await coverUrl(book('txt'))).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('opens two files at a time, and a cancelled one never starts', async () => {
    const release: (() => void)[] = [];
    read.mockImplementation(
      (path: string) =>
        new Promise((resolve) => {
          release.push(() => resolve(files.get(path) ?? new Uint8Array()));
        }),
    );
    const entries = [book('epub'), book('epub'), book('epub'), book('epub')];
    for (const entry of entries) files.set(entry.path, epubWithCover());
    const abort = new AbortController();
    const waiting = entries.map((entry, index) =>
      coverUrl(entry, index === 2 ? abort.signal : undefined),
    );
    // Sidecar and cache lookups come first; give them time to miss.
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    abort.abort();
    while (release.length) {
      release.shift()?.();
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const results = await Promise.all(waiting);
    expect(results[2]).toBeNull();
    expect(results.filter(Boolean)).toHaveLength(3);
    expect(read).not.toHaveBeenCalledWith(entries[2]?.path);
  });

  it('does not remember a cancelled search as no cover', async () => {
    const entry = book('epub');
    files.set(entry.path, epubWithCover());
    const abort = new AbortController();
    abort.abort();
    expect(await coverUrl(entry, abort.signal)).toBeNull();
    expect(await coverUrl(entry)).not.toBeNull();
  });
});
