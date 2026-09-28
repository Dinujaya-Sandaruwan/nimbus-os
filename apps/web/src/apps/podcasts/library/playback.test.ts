import { beforeEach, describe, expect, it, vi } from 'vitest';

import { playTracks, stop, usePlayerStore } from '@/stores/player';

import type { Episode } from '../feeds/types';

import {
  playEpisode,
  resetPlayback,
  setSleepTimer,
  setSpeed,
  streamUrl,
  usePlayback,
} from './playback';
import { enqueue, refOf, resetLibrary, setDownload, setProgress, useLibrary } from './store';

vi.mock('@/system/fs', () => ({
  fs: { read: vi.fn(() => Promise.resolve(new Uint8Array(4))), remove: vi.fn(), stat: vi.fn() },
}));

vi.mock('@/system/network/web-access', () => ({
  webAccess: () =>
    Promise.resolve({
      mode: 'proxy',
      web: '',
      files: 'https://relay.example/web/fetch',
      token: 't',
    }),
}));

const SHOW = { url: 'https://feeds.example/show', title: 'Show', author: 'Host' };

const episode = (id: string, audio = `https://cdn.example/${id}.mp3`): Episode => ({
  id,
  title: `Episode ${id}`,
  description: '',
  summary: '',
  published: 1,
  duration: 3600,
  type: 'full',
  explicit: false,
  transcripts: [],
  audio: { url: audio, type: 'audio/mpeg' },
});

const A = refOf(SHOW, episode('a'));
const B = refOf(SHOW, episode('b'));

let audio: HTMLMediaElement | undefined;
let pause: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
    audio = play.mock.contexts.at(-1) as HTMLMediaElement;
    return Promise.resolve();
  });
  pause = vi.fn<() => void>();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:episode');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  stop();
  resetLibrary();
  resetPlayback();
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const track = () => usePlayerStore.getState().queue[0];
/** Pretends the audio has played up to `time`. */
const playTo = (time: number, status: 'playing' | 'paused' = 'playing') =>
  usePlayerStore.setState({ time, status, duration: 3600 });

describe('playEpisode', () => {
  it('streams from where the listener left off, at their speed', async () => {
    setProgress(A.key, 600, 3600);
    useLibrary.setState((s) => ({ settings: { ...s.settings, rate: 1.5 } }));
    await playEpisode(A);
    await flush();
    expect(track()).toMatchObject({ url: 'https://cdn.example/a.mp3', startAt: 600 });
    expect(usePlayerStore.getState()).toMatchObject({ owner: 'podcasts', rate: 1.5 });
    expect(useLibrary.getState().history).toEqual([A.key]);
  });

  it('plays the downloaded file when there is one', async () => {
    setDownload(A, { path: '/home/user/Podcasts/Show/a.mp3', size: 4, added: 1 });
    await playEpisode(A);
    expect(track()).toMatchObject({ path: '/home/user/Podcasts/Show/a.mp3' });
    expect(track()?.url).toBeUndefined();
  });

  it('streams plain-http episodes through the relay on a secure page', async () => {
    expect(await streamUrl('https://cdn.example/a.mp3')).toBe('https://cdn.example/a.mp3');
    vi.stubGlobal('location', { protocol: 'https:' });
    expect(await streamUrl('http://cdn.example/a.mp3')).toBe(
      'https://relay.example/web/fetch?url=http%3A%2F%2Fcdn.example%2Fa.mp3&t=t',
    );
    vi.unstubAllGlobals();
  });

  it('saves the place as it plays and when paused', async () => {
    await playEpisode(A);
    await flush();
    playTo(3);
    expect(useLibrary.getState().progress[A.key]).toBeUndefined();
    playTo(7);
    expect(useLibrary.getState().progress[A.key]?.position).toBe(7);
    playTo(8, 'paused');
    expect(useLibrary.getState().progress[A.key]?.position).toBe(8);
  });

  it('keeps each episode’s own place when switching', async () => {
    await playEpisode(A);
    await flush();
    playTo(100);
    await playEpisode(B);
    await flush();
    expect(useLibrary.getState().progress[A.key]?.position).toBe(100);
    expect(useLibrary.getState().progress[B.key]).toBeUndefined();
  });

  it('saves the place when another app takes the player', async () => {
    await playEpisode(A);
    await flush();
    playTo(42, 'paused');
    playTo(50);
    playTracks([{ path: '/music/song.mp3', title: 'Song', artist: '', album: '' }]);
    expect(useLibrary.getState().progress[A.key]?.position).toBe(50);
    expect(usePlayback.getState().current).toBeNull();
  });
});

describe('when an episode ends', () => {
  it('marks it played and moves on through Up Next', async () => {
    enqueue(B);
    await playEpisode(A);
    await flush();
    audio?.dispatchEvent(new Event('ended'));
    await flush();
    expect(useLibrary.getState().progress[A.key]?.played).toBe(true);
    expect(usePlayback.getState().current?.key).toBe(B.key);
    expect(useLibrary.getState().queue).toEqual([]);
  });

  it('stops there when the sleep timer is set to the end of the episode', async () => {
    enqueue(B);
    await playEpisode(A);
    await flush();
    setSleepTimer('episode');
    audio?.dispatchEvent(new Event('ended'));
    await flush();
    expect(usePlayback.getState()).toMatchObject({ current: { key: A.key }, sleep: null });
    expect(useLibrary.getState().queue).toEqual([B.key]);
  });
});

describe('controls', () => {
  it('pauses when the sleep timer runs out', async () => {
    vi.useFakeTimers();
    await playEpisode(A);
    playTo(10);
    setSleepTimer(15);
    expect(usePlayback.getState().sleep).toMatchObject({ kind: 'at' });
    vi.advanceTimersByTime(15 * 60_000);
    expect(pause).toHaveBeenCalled();
    expect(usePlayback.getState().sleep).toBeNull();
    vi.useRealTimers();
  });

  it('remembers the speed for later episodes', async () => {
    await playEpisode(A);
    setSpeed(2);
    expect(useLibrary.getState().settings.rate).toBe(2);
  });
});
