import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import { createEffect, createSequence } from '../model/create';
import type { Clip, Effect } from '../model/types';
import {
  apply,
  invert,
  matteTracks,
  motionMatrix,
  multiply,
  trackMatteOf,
  videoLayersAt,
} from './layers';

const withMotion = (clip: Clip, params: Record<string, number | boolean | number[]>): Clip => ({
  ...clip,
  effects: clip.effects.map((e) =>
    e.type === 'motion'
      ? {
          ...e,
          params: {
            ...e.params,
            ...Object.fromEntries(
              Object.entries(params).map(([k, value]) => [k, { value, keyframes: null }]),
            ),
          },
        }
      : e,
  ),
});

describe('videoLayersAt', () => {
  it('mixes clips through a transition, holding the last frame past the media', () => {
    const { project, clip, build } = fixture();
    const fade = {
      id: 't',
      type: 'cross-dissolve',
      duration: 20,
      offset: 10,
      reversed: false,
      params: {},
    };
    // A ends 10 s into its 10 s file, so its handle past the cut has no media.
    const sequence = build([
      [clip('A', 0, 30, { sourceIn: 9 }), clip('B', 30, 30, { transitionIn: fade })],
    ]);
    const [layer] = videoLayersAt(project, sequence, 35);
    const picture = layer?.picture;
    if (picture?.kind !== 'transition') throw new Error('expected a transition layer');
    expect(picture.progress).toBeCloseTo(0.775);
    expect(picture.from?.clip.name).toBe('A');
    expect(picture.to?.clip.name).toBe('B');
    expect(picture.from?.picture).toMatchObject({ kind: 'media', time: 9.999 });
    expect(videoLayersAt(project, sequence, 41)[0]?.picture.kind).toBe('media');
  });

  it('stacks the clips under the playhead from V1 up', () => {
    const { project, clip, build } = fixture();
    const sequence = build([[clip('low', 0, 30)], [clip('high', 10, 30)]]);
    expect(videoLayersAt(project, sequence, 5).map((l) => l.clip.name)).toEqual(['low']);
    expect(videoLayersAt(project, sequence, 15).map((l) => l.clip.name)).toEqual(['low', 'high']);
    expect(videoLayersAt(project, sequence, 35).map((l) => l.clip.name)).toEqual(['high']);
  });

  it('leaves out disabled clips and tracks with output off', () => {
    const { project, clip, build } = fixture();
    let sequence = build([[clip('off', 0, 30, { enabled: false })], [clip('on', 0, 30)]]);
    expect(videoLayersAt(project, sequence, 0).map((l) => l.clip.name)).toEqual(['on']);
    sequence = {
      ...sequence,
      videoTracks: sequence.videoTracks.map((t, i) => (i === 1 ? { ...t, output: false } : t)),
    };
    expect(videoLayersAt(project, sequence, 0)).toEqual([]);
  });

  it('reads the source frame the clip shows, after speed', () => {
    const { project, clip, build } = fixture();
    const sequence = build([[clip('fast', 30, 30, { sourceIn: 2, speed: 2 })]]);
    const [layer] = videoLayersAt(project, sequence, 45);
    expect(layer?.picture).toMatchObject({ kind: 'media', time: 3 });
  });

  it('names a media item’s proxy for playing from', () => {
    const { project, clip, build, media } = fixture();
    const sequence = build([[clip('a', 0, 30)]]);
    expect(videoLayersAt(project, sequence, 0)[0]?.picture).toMatchObject({ proxy: null });
    const proxied = { ...media, proxy: '/p/a_Proxy.mp4' };
    const all = { ...project, items: { ...project.items, [media.id]: proxied } };
    expect(videoLayersAt(all, sequence, 0)[0]?.picture).toMatchObject({
      kind: 'media',
      path: media.path,
      proxy: '/p/a_Proxy.mp4',
    });
  });

  it('reads subclips at file times, as their clips store them', () => {
    const { project, clip, build, media } = fixture();
    const sub = { ...media, range: { start: 4, end: 8 } };
    const all = { ...project, items: { ...project.items, [media.id]: sub } };
    const [layer] = videoLayersAt(all, build([[clip('sub', 0, 30, { sourceIn: 4 })]]), 15);
    expect(layer?.picture).toMatchObject({ kind: 'media', time: 4.5 });
  });

  it('draws nested sequences from their own layers', () => {
    const { project, clip, build, media } = fixture();
    const inner = { ...build([[clip('inside', 0, 60)]]), id: 'inner', name: 'Inner' };
    const outer = createSequence('Outer', undefined, null, { video: 1, audio: 0 });
    const nest: Clip = { ...clip('nest', 0, 60), sourceId: inner.id };
    const withNest = { ...outer, videoTracks: [{ ...outer.videoTracks[0]!, clips: [nest] }] };
    const all = { ...project, items: { ...project.items, inner, [outer.id]: withNest } };
    const [layer] = videoLayersAt(all, withNest, 10);
    expect(layer?.picture.kind).toBe('sequence');
    if (layer?.picture.kind === 'sequence') {
      expect(layer.picture.frame).toBe(10);
      expect(layer.picture.layers[0]?.picture).toMatchObject({ path: media.path });
    }
  });

  it('shows one angle of a multi-camera sequence, Camera 1 unless cut to another', () => {
    const { project, clip, build, media } = fixture();
    const other = { ...media, id: 'other', path: '/v/other.mp4' };
    const angles = build([[clip('one', 0, 60)], [{ ...clip('two', 0, 60), sourceId: other.id }]]);
    const multi = { ...angles, id: 'multi', name: 'Multi', multiCamera: true };
    const outer = createSequence('Outer', undefined, null, { video: 1, audio: 0 });
    const at = (camera?: number) => {
      const nest: Clip = { ...clip('nest', 0, 60), sourceId: multi.id, camera };
      const withNest = { ...outer, videoTracks: [{ ...outer.videoTracks[0]!, clips: [nest] }] };
      const all = { ...project, items: { ...project.items, other, multi, [outer.id]: withNest } };
      const [layer] = videoLayersAt(all, withNest, 10);
      return layer?.picture.kind === 'sequence' ? layer.picture.layers.map((l) => l.clip.name) : [];
    };
    expect(at()).toEqual(['one']);
    expect(at(1)).toEqual(['two']);
    expect(at(7)).toEqual(['two']);
  });

  it('reads opacity and blend mode', () => {
    const { project, clip, build } = fixture();
    const half = clip('half', 0, 30);
    const faded: Clip = {
      ...half,
      effects: half.effects.map((e) =>
        e.type === 'opacity'
          ? createEffect('opacity', { opacity: 50, blendMode: 'screen' }, true)
          : e,
      ),
    };
    const [layer] = videoLayersAt(project, build([[faded]]), 0);
    expect(layer).toMatchObject({ opacity: 0.5, blendMode: 'screen' });
  });
});

describe('motionMatrix', () => {
  const { sequence, clip } = fixture();
  const motion = (params: Record<string, number | boolean | number[]>): Effect | undefined =>
    withMotion(clip('m', 0, 1), params).effects.find((e) => e.type === 'motion');
  const size = { width: 1920, height: 1080 };

  it('fills the frame by default', () => {
    const m = motionMatrix(motion({}), 0, sequence, size);
    expect(apply(m, 0, 0)).toEqual([0, 0]);
    expect(apply(m, 1920, 1080)).toEqual([1920, 1080]);
  });

  it('scales and turns around the anchor point', () => {
    const m = motionMatrix(motion({ scale: 50, rotation: 90 }), 0, sequence, size);
    const [x, y] = apply(m, 960, 540);
    expect([x, y]).toEqual([960, 540]);
    const [rx, ry] = apply(m, 1920, 540);
    expect(rx).toBeCloseTo(960);
    expect(ry).toBeCloseTo(540 + 480);
  });

  it('scales width on its own when not uniform', () => {
    const m = motionMatrix(motion({ uniformScale: false, scaleWidth: 50 }), 0, sequence, size);
    expect(apply(m, 0, 0)).toEqual([480, 0]);
  });

  it('inverts and multiplies', () => {
    const m = motionMatrix(
      motion({ scale: 200, rotation: 30, position: [100, 50] }),
      0,
      sequence,
      size,
    );
    const back = invert(m);
    expect(back).not.toBeNull();
    const [x, y] = apply(multiply(back!, m), 12, 34);
    expect(x).toBeCloseTo(12);
    expect(y).toBeCloseTo(34);
  });
});

describe('trackMatteOf', () => {
  const setup = (settings: Record<string, string | boolean>, onOwnTrack = false) => {
    const { project, sequence: empty, clip, build } = fixture();
    const [v1, v2] = empty.videoTracks.map((t) => t.id);
    const key = createEffect('track-matte-key', {
      composite: 'alpha',
      reverse: false,
      ...settings,
      matte: onOwnTrack ? (v1 ?? '') : (v2 ?? ''),
    });
    const fill = clip('Fill', 0, 30);
    const sequence = build([[{ ...fill, effects: [...fill.effects, key] }], [clip('Text', 0, 30)]]);
    return { layers: videoLayersAt(project, sequence, 5), v2 };
  };

  it('reads the matte track, alpha or luma, and Reverse', () => {
    const { layers, v2 } = setup({ composite: 'luma', reverse: true });
    expect(layers[0] && trackMatteOf(layers[0])).toEqual({ track: v2, luma: true, reverse: true });
    expect(layers[1] && trackMatteOf(layers[1])).toBeNull();
    expect([...matteTracks(layers)]).toEqual([v2]);
  });

  it('does nothing without a matte track, or with its own', () => {
    const none = setup({}).layers;
    expect(none[0] && trackMatteOf({ ...none[0], effects: [] })).toBeNull();
    const own = setup({}, true).layers;
    expect(matteTracks(own).size).toBe(0);
  });

  it('still reads a matte whose track has its output off', () => {
    const { project, sequence: empty, clip, build } = fixture();
    const [v1, v2] = empty.videoTracks.map((t) => t.id);
    const key = createEffect('track-matte-key', {
      composite: 'alpha',
      reverse: false,
      matte: v2 ?? '',
    });
    const fill = clip('Fill', 0, 30);
    const built = build([[{ ...fill, effects: [...fill.effects, key] }], [clip('Text', 0, 30)]]);
    const hide = (hidden: (string | undefined)[]) => ({
      ...built,
      videoTracks: built.videoTracks.map((t) =>
        hidden.includes(t.id) ? { ...t, output: false } : t,
      ),
    });
    expect(videoLayersAt(project, hide([v2]), 5).map((l) => l.trackId)).toEqual([v1, v2]);
    // With nothing using it, a hidden track stays out.
    expect(videoLayersAt(project, hide([v1]), 5).map((l) => l.trackId)).toEqual([v2]);
  });
});
