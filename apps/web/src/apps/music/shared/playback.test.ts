import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  stop,
  usePlayerStore,
  type EngineEvents,
  type PlayerEngine,
  type Track,
} from '@/stores/player';

import { goTo } from './nav';
import {
  changeVolume,
  isUnplayable,
  playInOrder,
  playList,
  provideEngine,
  shufflePlay,
  showSourceShuffle,
  sourceShuffle,
  toggleMute,
  toggleSourceShuffle,
} from './playback';
import { markUnplayable, useMusicStore } from './store';

const song = (id: string): Track => ({
  path: `youtube:${id}`,
  title: id,
  artist: '',
  album: '',
});
const file = (name: string): Track => ({
  path: `/home/me/Music/${name}.mp3`,
  title: name,
  artist: '',
  album: '',
});

const engine = {
  connect: (_events: EngineEvents) => undefined,
  load: vi.fn(),
  hasMedia: () => true,
  play: vi.fn(),
  pause: vi.fn(),
  replay: vi.fn(),
  seek: vi.fn(),
  currentTime: () => 0,
  totalTime: () => null,
  setRate: vi.fn(),
  setVolume: vi.fn(),
  unload: vi.fn(),
} satisfies PlayerEngine;

const list = [song('a'), song('b'), song('c')];
const current = () => {
  const { queue, order, position } = usePlayerStore.getState();
  return queue[order[position] ?? -1];
};

beforeEach(() => {
  stop();
  provideEngine(engine);
  engine.load.mockClear();
  useMusicStore.setState({ shuffleBySource: {}, unplayable: {} });
  usePlayerStore.setState({ shuffle: false, volume: 1, status: 'idle' });
  goTo({ kind: 'driving' });
});

describe('playing a list', () => {
  it('shuffles Driving Music by default and leaves local files in order', () => {
    expect(sourceShuffle('driving')).toBe(true);
    expect(sourceShuffle('local')).toBe(false);
    playList(list, 1);
    expect(usePlayerStore.getState().shuffle).toBe(true);
    expect(current()?.title).toBe('b');
    const files = [file('x'), file('y')];
    playList(files, 1);
    expect(usePlayerStore.getState().shuffle).toBe(false);
    expect(current()?.title).toBe('y');
  });

  it('goes by the song’s source, as the listener last set it', () => {
    useMusicStore.setState({ shuffleBySource: { driving: false, local: true } });
    playList(list, 0);
    expect(usePlayerStore.getState().shuffle).toBe(false);
    playList([file('x')], 0);
    expect(usePlayerStore.getState().shuffle).toBe(true);
  });

  it('leaves unplayable songs out, unless that’s the one asked for', () => {
    markUnplayable('b', 150);
    playList(list, 0);
    expect(usePlayerStore.getState().queue.map((t) => t.title)).toEqual(['a', 'c']);
    playList(list, 1);
    expect(current()?.title).toBe('b');
    expect(isUnplayable(list[1] as Track)).toBe(false);
  });

  it('ignores a second double-click while the song is starting', () => {
    playList(list, 0);
    usePlayerStore.setState({ status: 'loading' });
    engine.load.mockClear();
    playList(list, 0);
    expect(engine.load).not.toHaveBeenCalled();
    playList(list, 1);
    expect(engine.load).toHaveBeenCalledOnce();
  });

  it('Shuffle Play and Play set the order without changing the remembered setting', () => {
    shufflePlay(list);
    expect(usePlayerStore.getState().shuffle).toBe(true);
    usePlayerStore.setState({ status: 'idle' });
    playInOrder(list);
    expect(usePlayerStore.getState().shuffle).toBe(false);
    expect(current()?.title).toBe('a');
    expect(useMusicStore.getState().shuffleBySource).toEqual({});
  });

  it('does nothing but explain when no song in the list can play', () => {
    for (const t of ['a', 'b', 'c']) markUnplayable(t, 101);
    engine.load.mockClear();
    shufflePlay(list);
    playInOrder(list);
    expect(engine.load).not.toHaveBeenCalled();
  });
});

describe('the shuffle button', () => {
  it('remembers the choice for the playing song’s source', () => {
    playList(list, 0);
    toggleSourceShuffle();
    expect(usePlayerStore.getState().shuffle).toBe(false);
    expect(useMusicStore.getState().shuffleBySource.driving).toBe(false);
  });

  it('follows the page on screen before anything plays', () => {
    showSourceShuffle();
    expect(usePlayerStore.getState().shuffle).toBe(true);
    goTo({ kind: 'mine' });
    showSourceShuffle();
    expect(usePlayerStore.getState().shuffle).toBe(false);
    toggleSourceShuffle();
    expect(useMusicStore.getState().shuffleBySource.local).toBe(true);
  });
});

describe('volume', () => {
  it('mutes and returns to the earlier level', () => {
    usePlayerStore.setState({ volume: 0.6 });
    toggleMute();
    expect(usePlayerStore.getState().volume).toBe(0);
    toggleMute();
    expect(usePlayerStore.getState().volume).toBe(0.6);
  });

  it('stays between silent and full', () => {
    usePlayerStore.setState({ volume: 0.95 });
    changeVolume(0.1);
    expect(usePlayerStore.getState().volume).toBe(1);
  });
});
