import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as FilmModule from '../../shared/film';
import { readMeta, type FilmMeta } from '../../shared/film';
import { usePrefs } from '../../shared/prefs';

import { useFilmOrder } from './useFilmOrder';

vi.mock('../../shared/film', async (original) => ({
  ...(await original<typeof FilmModule>()),
  readMeta: vi.fn(),
}));

const film = (name: string) => ({ name: `${name}.mp4`, path: `/videos/${name}.mp4` });
const FILMS = [film('a'), film('b'), film('c')];
const place = (at: number) => ({ time: 100, duration: 1000, at });

beforeEach(() => {
  usePrefs.setState({ librarySort: 'name', places: {}, watched: {} });
  vi.mocked(readMeta).mockReset();
});
afterEach(cleanup);

describe('useFilmOrder', () => {
  it('goes by name when the library does', () => {
    const { result } = renderHook(() => useFilmOrder(FILMS, FILMS[1]?.path ?? null));
    expect(result.current.previous?.name).toBe('a.mp4');
    expect(result.current.next?.name).toBe('c.mp4');
  });

  it('has nothing beyond the ends', () => {
    const { result, rerender } = renderHook(({ at }) => useFilmOrder(FILMS, at), {
      initialProps: { at: '/videos/a.mp4' },
    });
    expect(result.current.previous).toBeUndefined();
    rerender({ at: '/videos/c.mp4' });
    expect(result.current.next).toBeUndefined();
  });

  it('follows Recent, and stays put as the film being watched becomes the latest', () => {
    usePrefs.setState({
      librarySort: 'recent',
      places: { '/videos/c.mp4': place(30), '/videos/a.mp4': place(20) },
      watched: { '/videos/b.mp4': 10 },
    });
    const { result } = renderHook(() => useFilmOrder(FILMS, '/videos/a.mp4'));
    expect(result.current.previous?.name).toBe('c.mp4');
    expect(result.current.next?.name).toBe('b.mp4');

    act(() => {
      usePrefs.getState().savePlace('/videos/a.mp4', place(99));
    });
    expect(result.current.previous?.name).toBe('c.mp4');
  });

  it('follows Length once every film is measured, longest first', async () => {
    const lengths: Record<string, number> = {
      '/videos/a.mp4': 100,
      '/videos/b.mp4': 300,
      '/videos/c.mp4': 200,
    };
    vi.mocked(readMeta).mockImplementation((path) =>
      Promise.resolve({ duration: lengths[path] ?? 0 } as FilmMeta),
    );
    usePrefs.setState({ librarySort: 'length' });
    const { result } = renderHook(() => useFilmOrder(FILMS, '/videos/a.mp4'));
    await waitFor(() => {
      expect(result.current.previous?.name).toBe('c.mp4');
    });
    expect(result.current.next).toBeUndefined();
  });

  it("doesn't read lengths unless they're what the order goes by", () => {
    renderHook(() => useFilmOrder(FILMS, '/videos/a.mp4'));
    expect(readMeta).not.toHaveBeenCalled();
  });
});
