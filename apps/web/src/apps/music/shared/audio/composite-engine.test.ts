import { describe, expect, it, vi } from 'vitest';

import type { EngineEvents, PlayerEngine, Track } from '@/stores/player';

import { createCompositeEngine } from './composite-engine';

const fileSong: Track = { path: '/home/me/Music/a.mp3', title: 'a', artist: '', album: '' };
const streamSong: Track = { path: 'youtube:abc', title: 'b', artist: '', album: '' };
const request = { autoplay: true, rate: 1, natural: false };

function fakeEngine() {
  let reported: EngineEvents | undefined;
  const engine = {
    connect: vi.fn((events: EngineEvents) => {
      reported = events;
    }),
    load: vi.fn(),
    hasMedia: vi.fn(() => true),
    play: vi.fn(),
    pause: vi.fn(),
    replay: vi.fn(),
    seek: vi.fn(),
    currentTime: vi.fn(() => 0),
    totalTime: vi.fn(() => null),
    setRate: vi.fn(),
    setVolume: vi.fn(),
    unload: vi.fn(),
  } satisfies PlayerEngine;
  return { engine, events: () => reported as EngineEvents };
}

function setup(following: Track | null = null) {
  const local = fakeEngine();
  const stream = fakeEngine();
  const events: EngineEvents = {
    time: vi.fn(),
    duration: vi.fn(),
    playing: vi.fn(),
    paused: vi.fn(),
    buffering: vi.fn(),
    ended: vi.fn(),
    failed: vi.fn(),
    peekNext: vi.fn(() => following),
    nearEnd: vi.fn(() => true),
  };
  const engine = createCompositeEngine(local.engine, stream.engine);
  engine.connect(events);
  return { engine, local, stream, events };
}

describe('the composite engine', () => {
  it('sends each song to the engine that can play it', () => {
    const { engine, local, stream } = setup();
    engine.load(fileSong, request);
    expect(local.engine.load).toHaveBeenCalledWith(fileSong, request);
    expect(stream.engine.load).not.toHaveBeenCalled();
    engine.load(streamSong, request);
    expect(stream.engine.load).toHaveBeenCalledWith(streamSong, request);
  });

  it('lets go of the old engine when the source changes', () => {
    const { engine, local, stream } = setup();
    engine.load(fileSong, request);
    expect(local.engine.unload).not.toHaveBeenCalled();
    engine.load(streamSong, request);
    expect(local.engine.unload).toHaveBeenCalledOnce();
    engine.load(fileSong, request);
    expect(stream.engine.unload).toHaveBeenCalledOnce();
  });

  it('drives only the engine holding the song, but sets the volume on both', () => {
    const { engine, local, stream } = setup();
    engine.load(streamSong, request);
    engine.pause();
    expect(stream.engine.pause).toHaveBeenCalled();
    expect(local.engine.pause).not.toHaveBeenCalled();
    engine.setVolume(0.4);
    expect(stream.engine.setVolume).toHaveBeenCalledWith(0.4);
    expect(local.engine.setVolume).toHaveBeenCalledWith(0.4);
  });

  it('ignores reports from the engine not in use', () => {
    const { engine, local, stream, events } = setup();
    engine.load(streamSong, request);
    local.events().ended();
    local.events().failed(fileSong);
    expect(events.ended).not.toHaveBeenCalled();
    expect(events.failed).not.toHaveBeenCalled();
    stream.events().ended();
    expect(events.ended).toHaveBeenCalledOnce();
  });

  it('lets local songs run into local songs', () => {
    const { local, events } = setup({ ...fileSong, path: '/b.mp3' });
    expect(local.events().peekNext()?.path).toBe('/b.mp3');
    expect(local.events().nearEnd()).toBe(true);
    expect(events.nearEnd).toHaveBeenCalled();
  });

  it('keeps a local song from running into a streamed one', () => {
    const { local, events } = setup(streamSong);
    expect(local.events().peekNext()).toBeNull();
    expect(local.events().nearEnd()).toBe(false);
    expect(events.nearEnd).not.toHaveBeenCalled();
  });
});
