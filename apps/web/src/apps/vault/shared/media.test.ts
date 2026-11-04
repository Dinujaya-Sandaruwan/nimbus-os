import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadMedia, mediaKind } from './media';

afterEach(() => vi.unstubAllGlobals());

describe('mediaKind', () => {
  it('goes by the extension, whatever its case', () => {
    expect(mediaKind('Talks/one.MP3')).toBe('audio');
    expect(mediaKind('clip.webm')).toBe('video');
    expect(mediaKind('Notes.md')).toBeNull();
    expect(mediaKind('no-extension')).toBeNull();
  });
});

describe('loadMedia', () => {
  const entry = (size: number) => ({
    id: 1,
    name: 'x',
    path: '/x',
    type: 'file' as const,
    size,
    mtime: 0,
  });
  const read = () => Promise.resolve(new Uint8Array([1, 2, 3]));

  function stubUrls() {
    const createObjectURL = vi.fn(() => 'blob:made');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    return { createObjectURL, revokeObjectURL };
  }

  it('uses a file’s own address when it has one, without reading it', async () => {
    const reading = vi.fn(read);
    const media = await loadMedia(
      { read: reading, streamUrl: () => Promise.resolve('/stream/x.mp4') },
      '/v/x.mp4',
    );
    expect(media?.url).toBe('/stream/x.mp4');
    expect(reading).not.toHaveBeenCalled();
  });

  it('reads the file otherwise, and hands the address back when asked', async () => {
    const { createObjectURL, revokeObjectURL } = stubUrls();
    const media = await loadMedia(
      {
        read,
        stat: () => Promise.resolve(entry(3)),
        streamUrl: () => Promise.resolve(null),
      },
      '/v/x.mp3',
    );
    expect(media?.url).toBe('blob:made');
    const [blob] = createObjectURL.mock.calls[0] as unknown as [Blob];
    expect(blob.type).toBe('audio/mpeg');
    media?.release();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:made');
  });

  it('won’t read something too big to hold in memory', async () => {
    const reading = vi.fn(read);
    const media = await loadMedia(
      { read: reading, stat: () => Promise.resolve(entry(500 * 1024 * 1024)) },
      '/v/x.mp4',
    );
    expect(media).toBeNull();
    expect(reading).not.toHaveBeenCalled();
  });

  it('gives nothing when the file can’t be read', async () => {
    const media = await loadMedia({ read: () => Promise.reject(new Error('gone')) }, '/v/x.mp3');
    expect(media).toBeNull();
  });
});
