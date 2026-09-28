import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fs } from '@/system/fs';

import { next, playTracks, setRate, skip, stop, usePlayerStore, type Track } from './player';

vi.mock('@/system/fs', () => ({ fs: { read: vi.fn() } }));

const episode = (title: string, rest: Partial<Track> = {}): Track => ({
  path: `https://cdn.example.com/${title}.mp3`,
  url: `https://cdn.example.com/${title}.mp3`,
  title,
  artist: 'Host',
  album: 'Show',
  ...rest,
});

/** The player's audio element, caught when it is played. */
let audio: HTMLMediaElement | undefined;

beforeEach(() => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
    audio = play.mock.contexts.at(-1) as HTMLMediaElement;
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  stop();
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('player', () => {
  it('streams tracks with a web address without reading files', async () => {
    playTracks([episode('one')], 0, { owner: 'podcasts' });
    await flush();
    expect(audio?.src).toBe('https://cdn.example.com/one.mp3');
    expect(fs.read).not.toHaveBeenCalled();
    expect(usePlayerStore.getState().owner).toBe('podcasts');
  });

  it('starts where the listener left off, at their speed', async () => {
    playTracks([episode('one', { startAt: 125 })], 0, { rate: 1.5 });
    await flush();
    expect(usePlayerStore.getState().time).toBe(125);
    expect(audio?.playbackRate).toBe(1.5);

    setRate(9);
    expect(usePlayerStore.getState().rate).toBe(3);
    expect(audio?.playbackRate).toBe(3);
  });

  it('lets the owner decide what follows a track', async () => {
    const onEnded = vi.fn();
    const onNext = vi.fn();
    playTracks([episode('one'), episode('two')], 0, { onEnded, onNext });
    await flush();

    audio?.dispatchEvent(new Event('ended'));
    expect(onEnded).toHaveBeenCalledWith(expect.objectContaining({ title: 'one' }));
    next();
    expect(onNext).toHaveBeenCalled();
    expect(usePlayerStore.getState().position).toBe(0);
  });

  it('plays in order when asked, whatever the shuffle setting', () => {
    usePlayerStore.setState({ shuffle: true });
    const tracks = ['a', 'b', 'c', 'd', 'e'].map((t) => episode(t));
    playTracks(tracks, 2, { inOrder: true });
    expect(usePlayerStore.getState().order).toEqual([0, 1, 2, 3, 4]);
    expect(usePlayerStore.getState().position).toBe(2);
    usePlayerStore.setState({ shuffle: false });
  });

  it('skips within the track', async () => {
    playTracks([episode('one')]);
    await flush();
    if (!audio) throw new Error('not playing');
    audio.currentTime = 20;
    skip(-30);
    expect(usePlayerStore.getState().time).toBe(0);
    skip(30);
    expect(usePlayerStore.getState().time).toBe(30);
  });

  it('is only stopped by the app that is playing', async () => {
    playTracks([episode('one')], 0, { owner: 'podcasts' });
    await flush();
    stop('music');
    expect(usePlayerStore.getState().queue).toHaveLength(1);
    stop('podcasts');
    expect(usePlayerStore.getState().queue).toHaveLength(0);
    expect(usePlayerStore.getState().status).toBe('idle');
  });
});
