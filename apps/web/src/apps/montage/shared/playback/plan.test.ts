import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import { createEffect, createSequence } from '../model/create';
import type { Clip } from '../model/types';
import { audibleTracks, audioPlan, dbToGain, segmentSourceAt } from './plan';

describe('audioPlan', () => {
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
