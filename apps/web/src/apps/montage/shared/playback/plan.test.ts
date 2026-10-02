import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import { createEffect, createSequence } from '../model/create';
import type { Clip, Transition } from '../model/types';
import { audibleTracks, audioPlan, dbToGain, segmentSourceAt } from './plan';

const fadeOf = (type: string, duration: number, offset = 0): Transition => ({
  id: `${type}-${String(duration)}`,
  type,
  duration,
  offset,
  reversed: false,
  params: {},
});

describe('audioPlan', () => {
  it('plays bars and tone as a 1 kHz reference at -20 dB', () => {
    const { project, clip, build } = fixture();
    const bars = {
      id: 'bars',
      kind: 'generated' as const,
      generator: 'bars-and-tone' as const,
      name: 'Bars and Tone',
      binId: null,
      width: 1920,
      height: 1080,
      rate: { num: 30, den: 1 },
      duration: 10,
      color: '#000',
      label: 'violet' as const,
      inPoint: null,
      outPoint: null,
      markers: [],
    };
    const sequence = build([], [[clip('bars', 0, 30, { kind: 'audio', sourceId: bars.id })]]);
    const all = { ...project, items: { ...project.items, [bars.id]: bars } };
    const [segment] = audioPlan(all, sequence);
    expect(segment?.source).toEqual({ kind: 'tone', frequency: 1000 });
    expect(segment?.mixAt(0.5).gain).toBeCloseTo(dbToGain(-20));
  });

  it('places each audio clip in seconds with where it reads from', () => {
    const { project, clip, build, media } = fixture();
    const sequence = build([], [[clip('a', 30, 60, { kind: 'audio', sourceIn: 2 })]]);
    const [segment] = audioPlan(project, sequence);
    expect(segment).toMatchObject({
      start: 1,
      end: 3,
      sourceIn: 2,
      source: { kind: 'media', path: media.path },
      trackId: sequence.audioTracks[0]?.id,
    });
    expect(segmentSourceAt(segment!, 2)).toBe(3);
  });

  it('reads subclips at file times and leaves frame holds silent', () => {
    const { project, clip, build, media } = fixture();
    const sub = { ...media, range: { start: 4, end: 8 } };
    const all = { ...project, items: { ...project.items, [media.id]: sub } };
    const sequence = build(
      [],
      [
        [
          clip('sub', 0, 30, { kind: 'audio', sourceIn: 4 }),
          clip('hold', 30, 30, { kind: 'audio', speed: 0 }),
        ],
      ],
    );
    const plan = audioPlan(all, sequence);
    expect(plan.map((s) => s.sourceIn)).toEqual([4]);
  });

  it('reads reversed clips backwards from their end', () => {
    const { project, clip, build } = fixture();
    const sequence = build(
      [],
      [[clip('r', 0, 60, { kind: 'audio', sourceIn: 1, reversed: true })]],
    );
    const [segment] = audioPlan(project, sequence);
    expect(segmentSourceAt(segment!, 0)).toBe(3);
    expect(segmentSourceAt(segment!, 2)).toBe(1);
  });

  it('follows volume keyframes and clip gain', () => {
    const { project, clip, build } = fixture();
    const base = clip('v', 0, 60, { kind: 'audio', gain: 6 });
    const loud: Clip = {
      ...base,
      effects: base.effects.map((e) =>
        e.type === 'volume'
          ? {
              ...createEffect('volume', { bypass: false, level: 0 }, true),
              params: {
                bypass: { value: false, keyframes: null },
                level: {
                  value: 0,
                  keyframes: [
                    { time: 0, value: -6, interpolation: 'linear', easeIn: 0, easeOut: 0 },
                    { time: 2, value: -6, interpolation: 'linear', easeIn: 0, easeOut: 0 },
                  ],
                },
              },
            }
          : e,
      ),
    };
    const [segment] = audioPlan(project, build([], [[loud]]));
    expect(segment!.mixAt(1).gain).toBeCloseTo(1);
  });

  it('lists enabled audio effects with their keyframed values in source time', () => {
    const { project, clip, build } = fixture();
    const base = clip('fx', 30, 60, { kind: 'audio', sourceIn: 2 });
    const gain = createEffect('gain', { gain: 0 });
    const off = { ...createEffect('invert-audio', {}), enabled: false };
    const withFx: Clip = {
      ...base,
      effects: [
        ...base.effects,
        {
          ...gain,
          params: {
            gain: {
              value: 0,
              keyframes: [
                { time: 2, value: -12, interpolation: 'linear', easeIn: 0, easeOut: 0 },
                { time: 4, value: 0, interpolation: 'linear', easeIn: 0, easeOut: 0 },
              ],
            },
          },
        },
        off,
      ],
    };
    const [segment] = audioPlan(project, build([], [[withFx]]));
    expect(segment!.effects.map((e) => e.type)).toEqual(['gain']);
    // One second into the clip is three seconds into its source.
    expect(segment!.effects[0]!.valuesAt(2).gain).toBeCloseTo(-6);
  });

  it('flattens nested sequences, cut to the nest and through their track faders', () => {
    const { project, clip, build } = fixture();
    const inner = {
      ...build([], [[clip('inside', 0, 300, { kind: 'audio' })]]),
      id: 'inner',
    };
    inner.audioTracks = inner.audioTracks.map((t) => ({ ...t, volume: -6 }));
    const outer = createSequence('Outer', undefined, null, { video: 0, audio: 1 });
    const nest: Clip = {
      ...clip('nest', 30, 60, { kind: 'audio', sourceIn: 4 }),
      sourceId: 'inner',
    };
    const top = { ...outer, audioTracks: [{ ...outer.audioTracks[0]!, clips: [nest] }] };
    const all = { ...project, items: { ...project.items, inner, [top.id]: top } };
    const [segment] = audioPlan(all, top);
    expect(segment).toMatchObject({
      start: 1,
      end: 3,
      sourceIn: 4,
      trackId: top.audioTracks[0]?.id,
    });
    expect(segment!.mixAt(2).gain).toBeCloseTo(dbToGain(-6));
  });
});

describe('audibleTracks', () => {
  it('plays only soloed tracks when any are soloed', () => {
    const { sequence } = fixture();
    const [a1, a2] = sequence.audioTracks;
    expect(audibleTracks([a1!, { ...a2!, solo: true }])).toEqual([{ ...a2!, solo: true }]);
    expect(audibleTracks([a1!, { ...a2!, output: false }])).toEqual([a1]);
  });
});

describe('audio transitions', () => {
  it('crossfades clips at a cut, each playing into its handles', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 60, { kind: 'audio', sourceIn: 2 });
    const b = clip('b', 60, 60, {
      kind: 'audio',
      sourceIn: 5,
      transitionIn: fadeOf('constant-gain', 30, 15),
    });
    const [out, into] = audioPlan(project, build([], [[a, b]]));
    expect(out).toMatchObject({ start: 0, end: 2.5, sourceIn: 2 });
    expect(into).toMatchObject({ start: 1.5, end: 4, sourceIn: 4.5 });
    expect(out!.mixAt(1).gain).toBeCloseTo(1);
    expect(out!.mixAt(2).gain).toBeCloseTo(0.5);
    expect(into!.mixAt(2).gain).toBeCloseTo(0.5);
    expect(into!.mixAt(2.4).gain).toBeCloseTo(0.9);
    expect(into!.mixAt(3).gain).toBeCloseTo(1);
  });

  it('fades a lone clip out to silence without lengthening it', () => {
    const { project, clip, build } = fixture();
    const lone = clip('a', 0, 60, {
      kind: 'audio',
      transitionOut: fadeOf('constant-power', 30),
    });
    const [segment] = audioPlan(project, build([], [[lone]]));
    expect(segment).toMatchObject({ start: 0, end: 2 });
    expect(segment!.mixAt(0.5).gain).toBeCloseTo(1);
    expect(segment!.mixAt(1.5).gain).toBeCloseTo(Math.SQRT1_2);
    expect(segment!.mixAt(1.99).gain).toBeLessThan(0.02);
  });

  it('stops at the ends of the source when there are no handles', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 60, { kind: 'audio', sourceIn: 8 });
    const b = clip('b', 60, 60, {
      kind: 'audio',
      sourceIn: 0.25,
      transitionIn: fadeOf('constant-gain', 30, 15),
    });
    const [out, into] = audioPlan(project, build([], [[a, b]]));
    expect(out).toMatchObject({ start: 0, end: 2, sourceIn: 8 });
    expect(into).toMatchObject({ start: 1.75, sourceIn: 0 });
  });

  it('reads reversed clips further back to play late', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 60, { kind: 'audio', sourceIn: 3, reversed: true });
    const b = clip('b', 60, 60, { kind: 'audio', transitionIn: fadeOf('constant-gain', 30, 15) });
    const [out] = audioPlan(project, build([], [[a, b]]));
    expect(out).toMatchObject({ start: 0, end: 2.5, sourceIn: 2.5 });
    expect(segmentSourceAt(out!, 0)).toBeCloseTo(5);
  });
});
