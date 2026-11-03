import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Covers from '@/system/books/covers';
import type { FileEntry } from '@/system/fs';

import { BookCover } from './BookCover';

const coverUrl = vi.fn<(entry: FileEntry, signal?: AbortSignal) => Promise<string | null>>();

vi.mock('@/system/books/covers', async (original) => ({
  ...(await original<typeof Covers>()),
  coverUrl: (entry: FileEntry, signal?: AbortSignal) => coverUrl(entry, signal),
}));

let serial = 0;

function book(name = 'Quiet Rivers - Ana Field.epub'): FileEntry {
  serial += 1;
  return {
    name,
    path: `/home/ana/Books/${name}`,
    type: 'file',
    mode: 0o644,
    size: serial,
    mtime: serial,
  } as FileEntry;
}

function drawn(image: HTMLImageElement, width: number, height: number) {
  Object.defineProperty(image, 'naturalWidth', { value: width });
  Object.defineProperty(image, 'naturalHeight', { value: height });
  fireEvent.load(image);
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function parts(container: HTMLElement) {
  const slot = container.firstElementChild as HTMLElement;
  const cover = slot.firstElementChild as HTMLElement;
  return { slot, cover, image: cover.querySelector('img') };
}

describe('BookCover', () => {
  beforeEach(() => {
    coverUrl.mockReset();
    coverUrl.mockResolvedValue(null);
  });

  afterEach(cleanup);

  it('holds a book-shaped placeholder until the cover has loaded', async () => {
    coverUrl.mockResolvedValue('blob:one');
    const { container } = render(<BookCover entry={book()} width={120} height={180} />);
    const { slot, cover } = parts(container);
    expect(slot.style.width).toBe('120px');
    expect(slot.style.height).toBe('180px');
    expect(cover.style.width).toBe('120px');
    expect(cover.style.height).toBe('180px');
    expect(cover.dataset.loaded).toBeUndefined();

    await settle();
    expect(parts(container).image?.getAttribute('src')).toBe('blob:one');
    expect(cover.dataset.loaded).toBeUndefined();
  });

  it('takes the shape of the real cover, inside the same slot', async () => {
    coverUrl.mockResolvedValue('blob:square');
    const { container } = render(<BookCover entry={book()} width={120} height={180} />);
    await settle();
    const { slot, cover, image } = parts(container);
    act(() => drawn(image!, 600, 600));
    expect(cover.dataset.loaded).toBeDefined();
    expect(cover.style.width).toBe('120px');
    expect(cover.style.height).toBe('120px');
    expect(slot.style.height).toBe('180px');
  });

  it('fits a narrow cover by height, without cropping or stretching', async () => {
    coverUrl.mockResolvedValue('blob:narrow');
    const { container } = render(<BookCover entry={book()} width={120} height={180} />);
    await settle();
    const { cover, image } = parts(container);
    act(() => drawn(image!, 300, 900));
    expect(cover.style.height).toBe('180px');
    expect(parseFloat(cover.style.width)).toBeCloseTo(60);
  });

  it('sets a generated cover for a book that has none', async () => {
    const { container } = render(<BookCover entry={book()} width={120} height={180} />);
    await settle();
    expect(parts(container).image?.getAttribute('src')).toMatch(/^data:image\/svg/);
  });

  it('sets a generated cover when the found one will not draw', async () => {
    coverUrl.mockResolvedValue('blob:corrupt');
    const { container } = render(<BookCover entry={book()} width={120} height={180} />);
    await settle();
    fireEvent.error(parts(container).image!);
    expect(parts(container).image?.getAttribute('src')).toMatch(/^data:image\/svg/);
  });

  it('stops looking when it goes away', () => {
    coverUrl.mockReturnValue(new Promise(() => undefined));
    const { unmount } = render(<BookCover entry={book()} width={120} height={180} />);
    const signal = coverUrl.mock.calls[0]?.[1];
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it('waits to be scrolled near before looking', async () => {
    let seen: IntersectionObserverCallback = () => undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          seen = callback;
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    render(<BookCover entry={book()} width={120} height={180} />);
    expect(coverUrl).not.toHaveBeenCalled();
    act(() => {
      seen([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    });
    expect(coverUrl).toHaveBeenCalledTimes(1);
    await settle();
    vi.unstubAllGlobals();
  });
});
