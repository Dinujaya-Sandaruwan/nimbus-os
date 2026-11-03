import { describe, expect, it } from 'vitest';

import { GaplessPlayer, softenEdges, trimSilence, type AudioClip, type PlayerContext } from './playback';

interface FakeSource {
  buffer: { duration: number } | null;
  startedAt: number | null;
  stoppedAt: number | null;
}

function fakeContext() {
  const sources: FakeSource[] = [];
  const context = {
    currentTime: 0,
    outputLatency: 0,
    destination: {},
    state: 'running',
    createBuffer: (_channels: number, length: number, rate: number) => ({
      duration: length / rate,
      copyToChannel: () => undefined,
    }),
    createBufferSource: () => {
      const source: FakeSource & Record<string, unknown> = {
        buffer: null,
        startedAt: null,
        stoppedAt: null,
        connect: () => undefined,
        start: (at: number) => {
          source.startedAt = at;
        },
        stop: (at: number) => {
          source.stoppedAt = at;
        },
      };
      sources.push(source);
      return source;
    },
    createGain: () => ({
      connect: () => undefined,
      gain: { value: 1, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined },
    }),
    suspend: () => Promise.resolve(),
    resume: () => Promise.resolve(),
  };
  return { context: context as unknown as PlayerContext & { currentTime: number; outputLatency: number }, sources };
}

const clip = (seconds: number): AudioClip => ({
  samples: new Float32Array(Math.round(seconds * 1000)).fill(0.5),
  sampleRate: 1000,
});

describe('GaplessPlayer', () => {
  it('starts each clip exactly when the last ends, plus any gap', () => {
    const { context, sources } = fakeContext();
    const player = new GaplessPlayer(context);
    player.schedule(clip(1));
    player.schedule(clip(2));
    player.schedule(clip(1), { gap: 0.25 });
    expect(sources[0]?.startedAt).toBeCloseTo(0.05);
    expect(sources[1]?.startedAt).toBeCloseTo(1.05);
    expect(sources[2]?.startedAt).toBeCloseTo(3.3);
    expect(player.underruns).toBe(0);
  });

  it('reports a start and an end by what is being heard, allowing for output latency', () => {
    const { context } = fakeContext();
    context.outputLatency = 0.2;
    const player = new GaplessPlayer(context);
    const log: string[] = [];
    player.schedule(clip(1), {
      onStart: () => log.push('start'),
      onEnded: () => log.push('end'),
    });
    context.currentTime = 0.1;
    player.tick();
    expect(log).toEqual([]);
    context.currentTime = 0.26;
    player.tick();
    expect(log).toEqual(['start']);
    context.currentTime = 1.26;
    player.tick();
    expect(log).toEqual(['start', 'end']);
    expect(player.idle).toBe(true);
  });

  it('counts an underrun when audio arrives after the last has run out', () => {
    const { context } = fakeContext();
    const player = new GaplessPlayer(context);
    player.schedule(clip(1));
    context.currentTime = 2;
    player.tick();
    player.schedule(clip(1));
    expect(player.underruns).toBe(1);
  });

  it('knows how much is still to be heard', () => {
    const { context } = fakeContext();
    const player = new GaplessPlayer(context);
    player.schedule(clip(2));
    player.schedule(clip(3));
    context.currentTime = 1.05;
    expect(player.ahead).toBeCloseTo(4);
  });

  it('stops everything on clear and can start again at once', () => {
    const { context, sources } = fakeContext();
    const player = new GaplessPlayer(context);
    const log: string[] = [];
    player.schedule(clip(5), { onEnded: () => log.push('end') });
    context.currentTime = 1;
    player.clear();
    expect(sources[0]?.stoppedAt).toBeCloseTo(1.03);
    expect(player.ahead).toBe(0);
    player.schedule(clip(1));
    expect(sources[1]?.startedAt).toBeCloseTo(1.05);
    expect(player.underruns).toBe(0);
    context.currentTime = 7;
    player.tick();
    expect(log).toEqual([]);
  });
});

describe('softenEdges', () => {
  it('ramps the first and last samples only', () => {
    const made = clip(1);
    softenEdges(made);
    expect(made.samples[0]).toBe(0);
    expect(made.samples.at(-1)).toBe(0);
    expect(made.samples[500]).toBe(0.5);
  });
});

describe('trimSilence', () => {
  const clipWith = (before: number, speech: number, after: number): AudioClip => {
    const samples = new Float32Array(before + speech + after);
    samples.fill(0.5, before, before + speech);
    return { samples, sampleRate: 1000 };
  };

  it('cuts all but a little of the silence around speech', () => {
    const trimmed = trimSilence(clipWith(300, 100, 500));
    expect(trimmed.samples.length).toBe(25 + 100 + 60);
    expect(trimmed.samples[25]).toBe(0.5);
  });

  it('leaves speech with no silence around it alone', () => {
    expect(trimSilence(clipWith(0, 100, 0)).samples.length).toBe(100);
  });

  it('leaves a silent clip as it is', () => {
    expect(trimSilence(clipWith(10, 0, 10)).samples.length).toBe(20);
  });
});
