import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import type { EngineEvents, LoadRequest, Track } from '@/stores/player';

import {
  createLocalEngine,
  equalPowerCurve,
  type Fader,
  type LocalEngineDeps,
} from './local-engine';

const song = (name: string): Track => ({
  path: `/music/${name}.mp3`,
  title: name,
  artist: 'A',
  album: 'B',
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

/** Its controls are spies, which can be looked at without being called. */
type FakeAudio = Omit<HTMLAudioElement, 'play' | 'pause' | 'load'> &
  Record<'play' | 'pause' | 'load', Mock>;

function setup(settings: { crossfade?: number; gapless?: boolean } = {}) {
  const elements: FakeAudio[] = [];
  const faders: (Fader & { ramp: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> })[] = [];
  const scheduled: { run: () => void; ms: number; cancelled: boolean }[] = [];
  const read = vi.fn((path: string) => {
    if (path.includes('broken')) return Promise.reject(new Error('gone'));
    return Promise.resolve(new Uint8Array([1, 2, 3]));
  });
  const deps: LocalEngineDeps = {
    createElement: () => {
      const element = document.createElement('audio');
      elements.push(element as unknown as FakeAudio);
      let paused = true;
      Object.defineProperty(element, 'paused', { get: () => paused });
      element.play = vi.fn(() => {
        paused = false;
        return Promise.resolve();
      });
      element.pause = vi.fn(() => {
        paused = true;
      });
      element.load = vi.fn();
      return element;
    },
    read,
    streamUrl: vi.fn<LocalEngineDeps['streamUrl']>(() => Promise.resolve(null)),
    faderFor: () => {
      const fader = { ramp: vi.fn(), set: vi.fn() };
      faders.push(fader);
      return fader;
    },
    wake: vi.fn(),
    setMaster: vi.fn(() => true),
    crossfade: () => settings.crossfade ?? 0,
    gapless: () => settings.gapless ?? false,
    schedule: (run, ms) => {
      const entry = { run, ms, cancelled: false };
      scheduled.push(entry);
      return () => {
        entry.cancelled = true;
      };
    },
  };
  const engine = createLocalEngine(deps);
  let nextTrack: Track | null = null;
  const events: EngineEvents = {
    time: vi.fn(),
    duration: vi.fn(),
    playing: vi.fn(),
    paused: vi.fn(),
    buffering: vi.fn(),
    ended: vi.fn(),
    failed: vi.fn(),
    peekNext: vi.fn(() => nextTrack),
    nearEnd: vi.fn(() => {
      if (!nextTrack) return false;
      engine.load(nextTrack, request({ natural: true }));
      return true;
    }),
  };
  engine.connect(events);
  const place = (element: HTMLAudioElement, duration: number, time: number) => {
    Object.defineProperty(element, 'duration', { value: duration, configurable: true });
    element.currentTime = time;
    element.dispatchEvent(new Event('timeupdate'));
  };
  return {
    engine,
    events,
    elements,
    faders,
    scheduled,
    read,
    deps,
    place,
    setNext: (t: Track | null) => (nextTrack = t),
  };
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
});

describe('equalPowerCurve', () => {
  it('keeps the two sides at full power together', () => {
    const fadeIn = equalPowerCurve('in', 9);
    const fadeOut = equalPowerCurve('out', 9);
    for (let i = 0; i < 9; i++) {
      expect((fadeIn[i] ?? 0) ** 2 + (fadeOut[i] ?? 0) ** 2).toBeCloseTo(1, 5);
    }
    expect(fadeIn[0]).toBeCloseTo(0);
    expect(fadeOut[8]).toBeCloseTo(0);
  });
});

describe('local engine', () => {
  it('reads the song, then plays it', async () => {
    const { engine, elements, read } = setup();
    engine.load(song('one'), request());
    await flush();
    expect(read).toHaveBeenCalledWith('/music/one.mp3');
    expect(elements[0]?.play).toHaveBeenCalled();
    expect(engine.hasMedia()).toBe(true);
  });

  it('wakes the sound inside the click, before reading the file', () => {
    const { engine, deps } = setup();
    engine.load(song('one'), request());
    expect(deps.wake).toHaveBeenCalled();
  });

  it('reports a file it cannot read', async () => {
    const { engine, events } = setup();
    engine.load(song('broken'), request());
    await flush();
    expect(events.failed).toHaveBeenCalled();
  });

  it('does not start a song skipped while it was being read', async () => {
    const { engine, elements } = setup();
    engine.load(song('one'), request());
    engine.load(song('two'), request());
    await flush();
    expect(elements[0]?.play).toHaveBeenCalledTimes(1);
  });

  it('starts from a saved position, paused when asked', async () => {
    const { engine, elements, events } = setup();
    engine.load(song('one'), request({ autoplay: false, startAt: 42 }));
    await flush();
    expect(elements[0]?.currentTime).toBe(42);
    expect(elements[0]?.play).not.toHaveBeenCalled();
    expect(events.paused).toHaveBeenCalled();
  });

  it('crossfades into the next song, fading the old deck out', async () => {
    const { engine, elements, faders, scheduled, setNext, place } = setup({ crossfade: 6 });
    engine.load(song('one'), request());
    await flush();
    setNext(song('two'));
    const first = elements[0]!;

    place(first, 200, 180);
    await flush();
    expect(elements[1]?.src).toBeTruthy();
    expect(elements[1]?.play).not.toHaveBeenCalled();

    place(first, 200, 194.5);
    await flush();
    expect(elements[1]?.play).toHaveBeenCalled();
    expect(faders[1]?.ramp).toHaveBeenCalledWith(1, expect.closeTo(5.5), 'in');
    expect(faders[0]?.ramp).toHaveBeenCalledWith(0, expect.closeTo(5.5), 'out');
    expect(first.pause).not.toHaveBeenCalled();

    scheduled.at(-1)?.run();
    expect(first.pause).toHaveBeenCalled();
  });

  it('reports only the deck being heard once the fade has started', async () => {
    const { engine, elements, events, setNext, place } = setup({ crossfade: 6 });
    engine.load(song('one'), request());
    await flush();
    setNext(song('two'));
    const first = elements[0]!;
    place(first, 200, 180);
    await flush();
    place(first, 200, 196);
    await flush();
    vi.mocked(events.time).mockClear();
    first.dispatchEvent(new Event('timeupdate'));
    first.dispatchEvent(new Event('ended'));
    expect(events.time).not.toHaveBeenCalled();
    expect(events.ended).not.toHaveBeenCalled();
    elements[1]!.dispatchEvent(new Event('ended'));
    expect(events.ended).toHaveBeenCalled();
  });

  it('runs songs together without a fade when gapless', async () => {
    const { engine, elements, scheduled, setNext, place } = setup({ gapless: true });
    engine.load(song('one'), request());
    await flush();
    setNext(song('two'));
    const first = elements[0]!;
    place(first, 200, 180);
    await flush();
    place(first, 200, 199.8);
    await flush();
    expect(elements[1]?.play).not.toHaveBeenCalled();
    expect(scheduled.at(-1)?.ms).toBeCloseTo(200, 0);
    scheduled.at(-1)?.run();
    expect(elements[1]?.play).toHaveBeenCalled();
  });

  it('starts the next song on the end event if a throttled timer is late', async () => {
    const { engine, elements, events, setNext, place, scheduled } = setup({ gapless: true });
    engine.load(song('one'), request());
    await flush();
    setNext(song('two'));
    const first = elements[0]!;
    place(first, 200, 180);
    await flush();
    place(first, 200, 199.8);
    await flush();
    first.dispatchEvent(new Event('ended'));
    expect(elements[1]?.play).toHaveBeenCalled();
    expect(events.ended).not.toHaveBeenCalled();
    expect(scheduled.at(-1)?.cancelled).toBe(true);
  });

  it('just reports the end when gapless and crossfade are off', async () => {
    const { engine, elements, events, setNext, place } = setup();
    engine.load(song('one'), request());
    await flush();
    setNext(song('two'));
    const first = elements[0]!;
    place(first, 200, 199.9);
    await flush();
    expect(events.peekNext).not.toHaveBeenCalled();
    first.dispatchEvent(new Event('ended'));
    expect(events.ended).toHaveBeenCalled();
  });

  it('cuts a fade short when paused mid-way', async () => {
    const { engine, elements, faders, scheduled, setNext, place } = setup({ crossfade: 6 });
    engine.load(song('one'), request());
    await flush();
    setNext(song('two'));
    place(elements[0]!, 200, 180);
    await flush();
    place(elements[0]!, 200, 196);
    await flush();
    engine.pause();
    expect(scheduled.at(-1)?.cancelled).toBe(true);
    expect(elements[0]?.pause).toHaveBeenCalled();
    expect(elements[1]?.pause).toHaveBeenCalled();
    expect(faders[1]?.set).toHaveBeenLastCalledWith(1);
  });

  it('sets the master volume through the graph and leaves elements at full', async () => {
    const { engine, elements, deps } = setup();
    engine.load(song('one'), request());
    await flush();
    engine.setVolume(0.4);
    expect(deps.setMaster).toHaveBeenCalledWith(0.4);
    expect(elements[0]?.volume).toBe(1);
  });

  it('plays a song from a pack straight from the server', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const { engine, deps, read, elements } = setup();
    const url = 'http://host/images/music/ab.mp3';
    vi.mocked(deps.streamUrl).mockResolvedValueOnce(url);
    read.mockClear();
    engine.load(song('one'), request());
    await flush();
    expect(elements[0]?.src).toBe(url);
    expect(read).not.toHaveBeenCalled();
    revoke.mockClear();
    engine.unload();
    expect(revoke).not.toHaveBeenCalled();
  });

  it('lets go of everything when unloaded', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const { engine } = setup();
    engine.load(song('one'), request());
    await flush();
    engine.unload();
    expect(engine.hasMedia()).toBe(false);
    expect(revoke).toHaveBeenCalled();
  });
});
