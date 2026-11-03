// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { currentTrack, playTracks, stop } from '@/stores/player';

import { lookupCover } from '../shared/covers/lookup';
import { playOptions, provideEngine } from '../shared/playback';
import { streamPath } from '../shared/types';

import { fakeEngine, song } from './testing';
import { useEnrichCurrent } from './useEnrichCurrent';

vi.mock('../shared/covers/lookup', () => ({ lookupCover: vi.fn() }));

beforeAll(() => provideEngine(fakeEngine()));

afterEach(() => {
  cleanup();
  stop();
  vi.mocked(lookupCover).mockReset();
});

describe('useEnrichCurrent', () => {
  it('gives the current song the cover found online', async () => {
    vi.mocked(lookupCover).mockResolvedValue('https://covers.test/a.jpg');
    playTracks([song('One')], 0, playOptions());
    renderHook(() => useEnrichCurrent());
    await waitFor(() => expect(currentTrack()?.artwork).toBe('https://covers.test/a.jpg'));
  });

  it('falls back to a generated cover', async () => {
    vi.mocked(lookupCover).mockResolvedValue(null);
    playTracks([song('One')], 0, playOptions());
    renderHook(() => useEnrichCurrent());
    await waitFor(() => expect(currentTrack()?.artwork).toMatch(/^data:image\/svg/));
  });

  it('leaves songs with a picture, and streamed songs, alone', () => {
    playTracks([{ ...song('One'), artwork: 'blob:mine' }], 0, playOptions());
    renderHook(() => useEnrichCurrent());
    playTracks([{ ...song('Two'), path: streamPath('abc') }], 0, playOptions());
    expect(lookupCover).not.toHaveBeenCalled();
  });
});
