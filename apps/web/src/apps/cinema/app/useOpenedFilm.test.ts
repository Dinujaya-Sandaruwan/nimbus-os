import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { AppProps } from '@/apps/types';

import { filmOfFile } from '../shared/film';

import { useOpenedFilm } from './useOpenedFilm';

const FIRST = '/home/someone/Videos/Some Film (2016).mkv';
const SECOND = '/home/someone/Videos/Other Film (2019).mkv';

afterEach(cleanup);

describe('useOpenedFilm', () => {
  it('starts with the film it was opened on, or none', () => {
    const { result } = renderHook(() => useOpenedFilm({ path: FIRST }));
    expect(result.current[0]?.path).toBe(FIRST);
    cleanup();
    const empty = renderHook(() => useOpenedFilm(undefined));
    expect(empty.result.current[0]).toBeNull();
  });

  it('loads a film opened while another is playing', () => {
    const { result, rerender } = renderHook(({ args }) => useOpenedFilm(args), {
      initialProps: { args: { path: FIRST } },
    });
    rerender({ args: { path: SECOND } });
    expect(result.current[0]?.path).toBe(SECOND);
  });

  it('leaves the film alone when the one playing is asked for again', () => {
    const { result, rerender } = renderHook(({ args }) => useOpenedFilm(args), {
      initialProps: { args: { path: FIRST } },
    });
    const playing = result.current[0];
    rerender({ args: { path: FIRST } });
    expect(result.current[0]).toBe(playing);
  });

  it('keeps a film chosen in the window when args come without a path', () => {
    const initialProps: { args: AppProps['args'] } = { args: { path: FIRST } };
    const { result, rerender } = renderHook(({ args }) => useOpenedFilm(args), { initialProps });
    const chosen = filmOfFile(new File(['x'], 'some film.mp4'));
    act(() => result.current[1](chosen));
    rerender({ args: {} });
    expect(result.current[0]).toBe(chosen);
  });
});
