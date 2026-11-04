import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EngineEvents, LoadRequest, Track } from '@/stores/player';

import type { YouTubeConstructor, YouTubeOptions, YouTubePlayer } from './youtube-api';
import {
  classifyYouTubeError,
  createYouTubeEngine,
  type YouTubeEngineDeps,
} from './youtube-engine';

const song = (id: string): Track => ({
  path: `youtube:${id}`,
  title: id,
  artist: 'A',
  album: 'My Playlist',
  duration: 200,
});

const request = (over: Partial<LoadRequest> = {}): LoadRequest => ({
  autoplay: true,
  rate: 1,
  natural: false,
  ...over,
});

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

function setup(over: Partial<YouTubeEngineDeps> = {}) {
  let options: YouTubeOptions | undefined;
  const player = {
    loadVideoById: vi.fn(),
    cueVideoById: vi.fn(),
    playVideo: vi.fn(),
    pauseVideo: vi.fn(),
    stopVideo: vi.fn(),
    seekTo: vi.fn(),
    getCurrentTime: vi.fn(() => 12),
    getDuration: vi.fn(() => 201),
    setVolume: vi.fn(),
    mute: vi.fn(),
    unMute: vi.fn(),
    destroy: vi.fn(),
  } satisfies YouTubePlayer;
  const Player = vi.fn(function (_host: HTMLElement, given: YouTubeOptions) {
    options = given;
    return player;
  }) as unknown as YouTubeConstructor;
  const host = document.createElement('div');
  let online: (() => void) | undefined;
  const deps: YouTubeEngineDeps = {
    api: vi.fn(() => Promise.resolve(Player)),
    host: () => host,
    isOnline: () => true,
    onOnline: (listener) => {
      online = listener;
      return () => {
        online = undefined;
      };
    },
    setShowing: vi.fn(),
    notice: vi.fn(),
    markUnplayable: vi.fn(),
    refused: vi.fn(),
    transientFailure: vi.fn(),
    origin: () => 'https://pepol.test',
    ...over,
  };
  const engine = createYouTubeEngine(deps);
  const events: EngineEvents = {
    time: vi.fn(),
    duration: vi.fn(),
    playing: vi.fn(),
    paused: vi.fn(),
    buffering: vi.fn(),
    ended: vi.fn(),
    failed: vi.fn(),
    peekNext: vi.fn(() => null),
    nearEnd: vi.fn(() => false),
  };
  engine.connect(events);
  return {
    engine,
    events,
    player,
    deps,
    Player,
    host,
    options: () => options!,
    goOnline: () => online?.(),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('classifyYouTubeError', () => {
  it('tells gone, refused, misconfigured and passing problems apart', () => {
    expect(classifyYouTubeError(2)).toBe('missing');
    expect(classifyYouTubeError(100)).toBe('missing');
    expect(classifyYouTubeError(101)).toBe('refused');
    expect(classifyYouTubeError(150)).toBe('refused');
    expect(classifyYouTubeError(153)).toBe('config');
    expect(classifyYouTubeError(5)).toBe('transient');
  });
});

describe('the YouTube engine', () => {
  it('asks for the player only when a song is played, on the privacy-enhanced host', async () => {
    const { engine, deps, Player, options } = setup();
    expect(deps.api).not.toHaveBeenCalled();
    engine.load(song('abc'), request());
    await flush();
    expect(Player).toHaveBeenCalledTimes(1);
    expect(options().host).toBe('https://www.youtube-nocookie.com');
    expect(options().videoId).toBe('abc');
    expect(options().playerVars).toMatchObject({
      autoplay: 1,
      controls: 0,
      origin: 'https://pepol.test',
    });
    expect(options().playerVars).not.toHaveProperty('modestbranding');
    expect(deps.setShowing).toHaveBeenCalledWith(true);
  });

  it('reuses one player, loading the song that was picked while it started up', async () => {
    const { engine, player, Player, options } = setup();
    engine.load(song('one'), request());
    await flush();
    engine.load(song('two'), request());
    await flush();
    expect(Player).toHaveBeenCalledTimes(1);
    options().events.onReady();
    expect(player.loadVideoById).toHaveBeenCalledWith({ videoId: 'two' });
    engine.load(song('three'), request({ startAt: 30 }));
    expect(player.loadVideoById).toHaveBeenLastCalledWith({ videoId: 'three', startSeconds: 30 });
    expect(Player).toHaveBeenCalledTimes(1);
  });

  it('follows what the player says it is doing', async () => {
    const { engine, events, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    options().events.onStateChange({ data: 3 });
    expect(events.buffering).toHaveBeenCalled();
    options().events.onStateChange({ data: 1 });
    expect(events.playing).toHaveBeenCalled();
    expect(events.duration).toHaveBeenCalledWith(201);
    vi.mocked(events.time).mockClear();
    vi.advanceTimersByTime(1000);
    expect(events.time).toHaveBeenCalledWith(12);
    options().events.onStateChange({ data: 2 });
    expect(events.paused).toHaveBeenCalled();
    vi.mocked(events.time).mockClear();
    vi.advanceTimersByTime(2000);
    expect(events.time).not.toHaveBeenCalled();
    options().events.onStateChange({ data: 0 });
    expect(events.ended).toHaveBeenCalled();
  });

  it.each([101, 150, 100, 2])(
    'marks a video with error %i and moves on, without a popup',
    async (code) => {
      const { engine, events, deps, options } = setup();
      engine.load(song('nope'), request());
      await flush();
      options().events.onReady();
      options().events.onError({ data: code });
      expect(deps.markUnplayable).toHaveBeenCalledWith('nope', code);
      if (code === 101 || code === 150) {
        expect(deps.refused).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'nope' }),
          'nope',
        );
      } else {
        expect(deps.refused).not.toHaveBeenCalled();
      }
      expect(events.failed).toHaveBeenCalledWith(expect.objectContaining({ title: 'nope' }), {
        quiet: true,
      });
    },
  );

  it('moves on from a passing error without marking the video', async () => {
    const { engine, events, deps, options } = setup();
    engine.load(song('flaky'), request());
    await flush();
    options().events.onError({ data: 5 });
    expect(deps.markUnplayable).not.toHaveBeenCalled();
    expect(deps.transientFailure).toHaveBeenCalled();
    expect(events.failed).toHaveBeenCalled();
  });

  it('stops rather than skipping through the list when the embed is misconfigured', async () => {
    const { engine, events, deps, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onError({ data: 153 });
    expect(deps.notice).toHaveBeenLastCalledWith({ kind: 'config' });
    expect(events.failed).not.toHaveBeenCalled();
    expect(events.paused).toHaveBeenCalled();
  });

  it('waits for the connection when offline, then plays', async () => {
    const offline = { value: true };
    const { engine, events, deps, Player, goOnline } = setup({ isOnline: () => !offline.value });
    engine.load(song('one'), request());
    await flush();
    expect(Player).not.toHaveBeenCalled();
    expect(deps.notice).toHaveBeenLastCalledWith({ kind: 'offline' });
    expect(events.paused).toHaveBeenCalled();
    offline.value = false;
    goOnline();
    await flush();
    expect(Player).toHaveBeenCalled();
  });

  it('offers a retry when the API cannot be loaded', async () => {
    const api = vi.fn(() => Promise.reject(new Error('blocked')));
    const { engine, deps, events } = setup({ api: api });
    engine.load(song('one'), request());
    await flush();
    const notice = vi.mocked(deps.notice).mock.lastCall?.[0];
    expect(notice?.kind).toBe('unreachable');
    expect(events.paused).toHaveBeenCalled();
    if (notice?.kind === 'unreachable') notice.retry();
    await flush();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('takes no notice of the pause the player makes on its way to the next song', async () => {
    const { engine, events, player, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    options().events.onStateChange({ data: 1 });

    engine.load(song('two'), request());
    expect(player.loadVideoById).toHaveBeenCalledWith({ videoId: 'two' });
    options().events.onStateChange({ data: -1 });
    options().events.onStateChange({ data: 2 });
    expect(events.paused).not.toHaveBeenCalled();

    // Once the new song is under way, a pause is the listener's own.
    options().events.onStateChange({ data: 3 });
    options().events.onStateChange({ data: 1 });
    options().events.onStateChange({ data: 2 });
    expect(events.paused).toHaveBeenCalledOnce();
  });

  it('honours a pause pressed while the next song is on its way', async () => {
    const { engine, events, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    engine.load(song('two'), request());
    engine.pause();
    options().events.onStateChange({ data: 2 });
    expect(events.paused).toHaveBeenCalled();
  });

  it('keeps waiting, and says so, when the song is still loading after the wait for autoplay', async () => {
    const { engine, deps, events, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    options().events.onStateChange({ data: 3 });
    vi.advanceTimersByTime(9000);
    expect(deps.notice).toHaveBeenLastCalledWith({ kind: 'slow' });
    expect(events.paused).not.toHaveBeenCalled();

    options().events.onStateChange({ data: 1 });
    expect(deps.notice).toHaveBeenLastCalledWith(null);
    expect(events.playing).toHaveBeenCalled();
  });

  it('asks the listener to press play if autoplay is blocked', async () => {
    const { engine, deps, events, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    vi.advanceTimersByTime(9000);
    expect(deps.notice).toHaveBeenLastCalledWith({ kind: 'autoplay' });
    expect(events.paused).toHaveBeenCalled();
  });

  it('does not nag once the song has started', async () => {
    const { engine, deps, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onStateChange({ data: 1 });
    vi.advanceTimersByTime(9000);
    expect(deps.notice).not.toHaveBeenCalledWith({ kind: 'autoplay' });
  });

  it('cues without playing when restoring', async () => {
    const { engine, options, events } = setup();
    engine.load(song('one'), request({ autoplay: false, startAt: 40 }));
    await flush();
    expect(options().playerVars).toMatchObject({ autoplay: 0, start: 40 });
    options().events.onReady();
    options().events.onStateChange({ data: 5 });
    expect(events.paused).toHaveBeenCalled();
  });

  it('pauses while the window is hidden and resumes when it returns', async () => {
    const { engine, player, deps, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    options().events.onStateChange({ data: 1 });

    engine.setHidden(true);
    expect(player.pauseVideo).toHaveBeenCalled();
    expect(deps.setShowing).toHaveBeenLastCalledWith(false);
    expect(deps.notice).toHaveBeenLastCalledWith({ kind: 'hidden' });
    options().events.onStateChange({ data: 2 });

    engine.setHidden(false);
    expect(player.playVideo).toHaveBeenCalled();
    expect(deps.setShowing).toHaveBeenLastCalledWith(true);
  });

  it('stays paused on return if the listener paused it themselves', async () => {
    const { engine, player, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    options().events.onStateChange({ data: 1 });
    engine.pause();
    options().events.onStateChange({ data: 2 });
    engine.setHidden(true);
    engine.setHidden(false);
    expect(player.playVideo).not.toHaveBeenCalled();
  });

  it('sets the player volume, muting at zero', async () => {
    const { engine, player, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    engine.setVolume(0.5);
    expect(player.setVolume).toHaveBeenLastCalledWith(50);
    engine.setVolume(0);
    expect(player.mute).toHaveBeenCalled();
  });

  it('hides and stops the player when unloaded', async () => {
    const { engine, player, deps, options } = setup();
    engine.load(song('one'), request());
    await flush();
    options().events.onReady();
    engine.unload();
    expect(player.stopVideo).toHaveBeenCalled();
    expect(engine.hasMedia()).toBe(false);
    expect(deps.setShowing).toHaveBeenLastCalledWith(false);
  });
});
