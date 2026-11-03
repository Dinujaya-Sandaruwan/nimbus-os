import { describe, expect, it, vi } from 'vitest';

import { BUFFER_AHEAD, Narrator, type NarratedChunk, type NarratorEvents } from './narrator';
import type { AudioClip, GaplessPlayer } from './playback';

interface Pending {
  text: string;
  speed: number;
  resolve: (clip: AudioClip) => void;
  reject: (error: Error) => void;
}

/** A player that records and a clock moved by hand. */
function setup(count = 4) {
  const pending: Pending[] = [];
  const scheduled: { seconds: number; gap: number; onStart?: () => void; onEnded?: () => void }[] = [];
  let ahead = 0;
  const player = {
    underruns: 0,
    get ahead() {
      return ahead;
    },
    get idle() {
      return scheduled.length === 0;
    },
    setAhead(value: number) {
      ahead = value;
    },
    schedule: (clip: AudioClip, options: { gap?: number; onStart?: () => void; onEnded?: () => void }) => {
      scheduled.push({ seconds: clip.samples.length / clip.sampleRate, gap: options.gap ?? 0, ...options });
      ahead += clip.samples.length / clip.sampleRate;
    },
    tick: () => undefined,
    pause: vi.fn(),
    resume: vi.fn(),
    clear: vi.fn(() => {
      scheduled.length = 0;
      ahead = 0;
    }),
  };
  let now = 0;
  let ticker: (() => void) | null = null;
  const events: NarratorEvents<NarratedChunk> = {
    onChunk: vi.fn(),
    onEnd: vi.fn(),
    onWaiting: vi.fn(),
    onSlow: vi.fn(),
    onError: vi.fn(),
  };
  const narrator = new Narrator<NarratedChunk>(
    (text, choice) =>
      new Promise<AudioClip>((resolve, reject) => {
        pending.push({ text, speed: choice.speed, resolve, reject });
      }),
    player as unknown as GaplessPlayer,
    events,
    {
      now: () => now,
      every: (run) => {
        ticker = run;
        return () => {
          ticker = null;
        };
      },
    },
  );
  const chunks: NarratedChunk[] = Array.from({ length: count }, (_, i) => ({
    text: `sentence ${String(i)}`,
    endsBlock: i === 1,
  }));
  const clipOf = (seconds: number): AudioClip => ({ samples: new Float32Array(seconds * 10), sampleRate: 10 });
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  return {
    narrator,
    player,
    pending,
    scheduled,
    events,
    chunks,
    clipOf,
    flush,
    tick: () => ticker?.(),
    advance: (seconds: number) => {
      now += seconds;
    },
    ticking: () => ticker !== null,
  };
}

describe('Narrator', () => {
  it('reports a sentence only when its audio starts, not when it is synthesized', async () => {
    const t = setup();
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.pending[0]?.resolve(t.clipOf(3));
    await t.flush();
    expect(t.events.onChunk).not.toHaveBeenCalled();
    t.scheduled[0]?.onStart?.();
    expect(t.events.onChunk).toHaveBeenCalledWith(t.chunks[0], 0, 3);
    expect(t.narrator.current).toBe(0);
  });

  it('holds a short first sentence until the next is ready, so talking never stalls right after it starts', async () => {
    const t = setup();
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.pending[0]?.resolve(t.clipOf(1));
    await t.flush();
    expect(t.scheduled).toHaveLength(0);
    t.tick();
    t.pending[1]?.resolve(t.clipOf(2));
    await t.flush();
    expect(t.scheduled.map((clip) => clip.seconds)).toEqual([1, 2]);
  });

  it('starts a short sentence straight away when it is the last one', async () => {
    const t = setup(1);
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.pending[0]?.resolve(t.clipOf(1));
    await t.flush();
    expect(t.scheduled).toHaveLength(1);
  });

  it('buffers ahead, one synthesis at a time, then stops until there is room', async () => {
    const t = setup();
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.tick();
    expect(t.pending).toHaveLength(1);
    t.pending[0]?.resolve(t.clipOf(BUFFER_AHEAD + 1));
    await t.flush();
    t.tick();
    expect(t.pending).toHaveLength(1);
    t.player.setAhead(1);
    t.tick();
    expect(t.pending).toHaveLength(2);
  });

  it('leaves a short breath after a sentence and a longer one after a paragraph', async () => {
    const t = setup();
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    for (let i = 0; i < 3; i++) {
      t.tick();
      t.pending[i]?.resolve(t.clipOf(1));
      await t.flush();
      await t.flush();
    }
    expect(t.scheduled.map((s) => s.gap)).toEqual([0, 0.28, 0.62]);
  });

  it('tells when the listener is waiting', async () => {
    const t = setup();
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    expect(t.events.onWaiting).toHaveBeenLastCalledWith(true);
    t.pending[0]?.resolve(t.clipOf(3));
    await t.flush();
    t.tick();
    expect(t.events.onWaiting).toHaveBeenLastCalledWith(false);
  });

  it('ends after the last sentence has finished being heard', async () => {
    const t = setup(1);
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.pending[0]?.resolve(t.clipOf(1));
    await t.flush();
    expect(t.events.onEnd).not.toHaveBeenCalled();
    t.scheduled[0]?.onEnded?.();
    expect(t.events.onEnd).toHaveBeenCalledOnce();
    expect(t.ticking()).toBe(false);
  });

  it('drops late audio from before a restart', async () => {
    const t = setup();
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.narrator.start(t.chunks, 2, { voice: 'a', speed: 1.5 });
    t.pending[0]?.resolve(t.clipOf(1));
    await t.flush();
    expect(t.scheduled).toHaveLength(0);
    expect(t.pending[1]?.text).toBe('sentence 2');
    expect(t.pending[1]?.speed).toBe(1.5);
  });

  it('says so when synthesis falls behind and the audio has run out', async () => {
    const t = setup(8);
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.player.underruns = 1;
    for (let i = 0; i < 4; i++) {
      t.tick();
      t.advance(1.5);
      t.pending[i]?.resolve(t.clipOf(1));
      await t.flush();
      await t.flush();
    }
    expect(t.events.onSlow).toHaveBeenCalledOnce();
  });

  it('gives a fast machine no such report, and ignores the first slow sentence', async () => {
    const t = setup(8);
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.advance(30);
    t.pending[0]?.resolve(t.clipOf(1));
    await t.flush();
    await t.flush();
    for (let i = 1; i < 5; i++) {
      t.tick();
      t.advance(0.4);
      t.pending[i]?.resolve(t.clipOf(1));
      await t.flush();
      await t.flush();
    }
    expect(t.events.onSlow).not.toHaveBeenCalled();
    expect(t.narrator.ratio).toBeCloseTo(0.4);
  });

  it('reports a synthesis failure', async () => {
    const t = setup();
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.pending[0]?.reject(new Error('no'));
    await t.flush();
    expect(t.events.onError).toHaveBeenCalledOnce();
  });

  it('pauses and resumes the player, and stop clears it', () => {
    const t = setup();
    t.narrator.start(t.chunks, 0, { voice: 'a', speed: 1 });
    t.narrator.pause();
    expect(t.player.pause).toHaveBeenCalledOnce();
    t.narrator.resume();
    expect(t.player.resume).toHaveBeenCalledOnce();
    t.narrator.stop();
    expect(t.player.clear).toHaveBeenCalled();
    expect(t.ticking()).toBe(false);
  });
});
