import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fs } from '@/system/fs';

import {
  addToQueue,
  clearUpcoming,
  currentTrack,
  jumpTo,
  moveUpcoming,
  next,
  playNext,
  playTracks,
  previous,
  removeFromOrder,
  restoreQueue,
  setRate,
  setRepeat,
  skip,
  stop,
  togglePlay,
  toggleShuffle,
  usePlayerStore,
  type EngineEvents,
  type PlayerEngine,
  type Track,
} from './player';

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
  it('tells the operating system whether a song is playing', () => {
    const session = { playbackState: 'none' };
    Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: session });
    try {
      usePlayerStore.setState({ status: 'loading' });
      expect(session.playbackState).toBe('playing');
      usePlayerStore.setState({ status: 'paused' });
      expect(session.playbackState).toBe('paused');
      usePlayerStore.setState({ status: 'idle' });
      expect(session.playbackState).toBe('none');
    } finally {
      Reflect.deleteProperty(navigator, 'mediaSession');
    }
  });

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

  it('takes a pause pressed while a file is still being read', async () => {
    let finish: (bytes: Uint8Array<ArrayBuffer>) => void = () => undefined;
    vi.mocked(fs.read).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    URL.createObjectURL = () => 'blob:song';
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockClear();
    playTracks([{ path: '/song.mp3', title: 'Song', artist: '', album: '' }]);
    expect(usePlayerStore.getState().status).toBe('loading');

    togglePlay();
    expect(usePlayerStore.getState().status).toBe('paused');

    finish(new Uint8Array(1));
    await flush();
    expect(play).not.toHaveBeenCalled();
    expect(usePlayerStore.getState().status).toBe('paused');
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

  const titles = () => {
    const { queue, order } = usePlayerStore.getState();
    return order.map((i) => queue[i]?.title);
  };
  const three = () => [episode('one'), episode('two'), episode('three')];
  const inOrder = () => usePlayerStore.setState({ shuffle: false, repeat: 'off' });

  it('slots songs in after the current one or at the end', () => {
    inOrder();
    playTracks(three(), 0);
    playNext([episode('soon')]);
    addToQueue([episode('later')]);
    expect(titles()).toEqual(['one', 'soon', 'two', 'three', 'later']);
    next();
    expect(currentTrack()?.title).toBe('soon');
  });

  it('moves a waiting song up instead of queueing it twice', () => {
    inOrder();
    playTracks(three(), 0);
    playNext([episode('three')]);
    expect(titles()).toEqual(['one', 'three', 'two']);
    playNext([episode('one')]);
    expect(titles()).toEqual(['one', 'one', 'three', 'two']);
  });

  it('removes and reorders only what is waiting', () => {
    inOrder();
    playTracks(three(), 1);
    removeFromOrder(1);
    expect(titles()).toEqual(['one', 'two', 'three']);
    removeFromOrder(0);
    expect(titles()).toEqual(['two', 'three']);
    expect(currentTrack()?.title).toBe('two');

    playNext([episode('soon')]);
    moveUpcoming(2, 1);
    expect(titles()).toEqual(['two', 'three', 'soon']);
    moveUpcoming(1, 0);
    expect(titles()).toEqual(['two', 'three', 'soon']);
    clearUpcoming();
    expect(titles()).toEqual(['two']);
  });

  it('jumps to a song in the queue', () => {
    inOrder();
    playTracks(three(), 0);
    jumpTo(2);
    expect(currentTrack()?.title).toBe('three');
  });

  it('does not repeat a song until a shuffled queue runs out, then walks back through it', () => {
    usePlayerStore.setState({ shuffle: true, repeat: 'all' });
    playTracks(three(), 0);
    const heard = [currentTrack()?.title];
    next();
    heard.push(currentTrack()?.title);
    next();
    heard.push(currentTrack()?.title);
    expect([...heard].sort()).toEqual(['one', 'three', 'two']);

    next();
    const { position, order } = usePlayerStore.getState();
    expect(position).toBe(3);
    expect(order).toHaveLength(6);
    expect(currentTrack()?.title).not.toBe(heard[2]);

    previous();
    expect(currentTrack()?.title).toBe(heard[2]);
    previous();
    previous();
    expect(currentTrack()?.title).toBe(heard[0]);
    previous();
    expect(currentTrack()?.title).toBe(heard[0]);
    setRepeat('off');
    usePlayerStore.setState({ shuffle: false });
  });

  it('keeps removed songs out when shuffle changes', () => {
    inOrder();
    playTracks(three(), 0);
    removeFromOrder(1);
    toggleShuffle();
    expect([...titles()].sort()).toEqual(['one', 'three']);
    toggleShuffle();
    expect(titles()).toEqual(['one', 'three']);
  });

  it('restores a saved queue paused, and plays it from where it stopped', async () => {
    restoreQueue({ tracks: three(), order: [2, 1, 0], position: 1, time: 42 });
    let state = usePlayerStore.getState();
    expect(state.status).toBe('paused');
    expect(state.time).toBe(42);
    expect(currentTrack()?.title).toBe('two');

    togglePlay();
    await flush();
    state = usePlayerStore.getState();
    expect(state.time).toBe(42);
    expect(audio?.src).toContain('two');
    expect(audio?.currentTime).toBe(42);
  });

  describe('with an engine of its own', () => {
    function fakeEngine() {
      let events: EngineEvents | undefined;
      const engine: PlayerEngine = {
        connect: (next) => {
          events = next;
        },
        load: vi.fn(),
        hasMedia: () => true,
        play: vi.fn(),
        pause: vi.fn(),
        replay: vi.fn(),
        seek: vi.fn(),
        currentTime: () => 3,
        totalTime: () => 10,
        setRate: vi.fn(),
        setVolume: vi.fn(),
        unload: vi.fn(),
      };
      return { engine, events: () => events! };
    }

    it('hands it the song, and tells it when one runs into the next', () => {
      inOrder();
      const { engine, events } = fakeEngine();
      playTracks(three(), 0, { engine });
      expect(engine.load).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'one' }),
        expect.objectContaining({ autoplay: true, natural: false }),
      );
      expect(events().peekNext()?.title).toBe('two');

      expect(events().nearEnd()).toBe(true);
      expect(currentTrack()?.title).toBe('two');
      expect(engine.load).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: 'two' }),
        expect.objectContaining({ natural: true }),
      );
    });

    it('does not run past the end, a repeated song or an owner that decides itself', () => {
      inOrder();
      const { engine, events } = fakeEngine();
      playTracks([episode('solo')], 0, { engine });
      expect(events().peekNext()).toBeNull();
      expect(events().nearEnd()).toBe(false);

      setRepeat('one');
      playTracks(three(), 0, { engine });
      expect(events().nearEnd()).toBe(false);
      setRepeat('off');

      playTracks(three(), 0, { engine, onEnded: vi.fn() });
      expect(events().nearEnd()).toBe(false);
    });

    it('lets go of it when the player stops', () => {
      inOrder();
      const { engine } = fakeEngine();
      playTracks(three(), 0, { engine });
      stop();
      expect(engine.unload).toHaveBeenCalled();
    });
  });
});
