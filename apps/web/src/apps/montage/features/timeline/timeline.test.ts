import { describe, expect, it } from 'vitest';

import { createClip, createSequence } from '../../shared/model/create';
import { fixture, layout } from '../../shared/edit/testing';
import { expandSelection } from '../../shared/model/lookup';
import { dropItems, dropPatch, keepOnly } from './drop';
import { frameAtX, rulerSteps, xOfFrame, zoomAround } from './geometry';
import { rowAt, trackRows, tracksBetween } from './rows';
import { clipsInRange, trackSelect } from './selection';
import { snapDelta, snapTargets } from './snap';

describe('geometry', () => {
  it('maps frames and pixels both ways', () => {
    const view = { zoom: 2, scroll: 100 };
    expect(xOfFrame(60, view)).toBe(20);
    expect(frameAtX(20, view)).toBe(60);
    expect(frameAtX(-500, view)).toBe(0);
  });

  it('zooms keeping the anchor in place', () => {
    const view = { zoom: 2, scroll: 100 };
    const zoomed = zoomAround(view, 2, 50);
    expect(xOfFrame(75, zoomed)).toBeCloseTo(50);
  });

  it('spaces ruler labels in frames or whole seconds', () => {
    const rate = { num: 30, den: 1 };
    expect(rulerSteps(20, rate)).toEqual({ major: 5, minor: 1 });
    expect(rulerSteps(2, rate).major).toBe(60);
    expect(rulerSteps(0.01, rate).major).toBe(9000);
  });
});

describe('snapping', () => {
  it('snaps the nearest edge to the nearest target', () => {
    expect(snapDelta([10, 40], 18, [0, 30, 60], 3)).toEqual({ delta: 20, at: 30 });
    expect(snapDelta([10, 40], 10, [0, 30, 60], 3)).toEqual({ delta: 10, at: null });
  });

  it('snaps to the playhead, markers and marks but not the dragged clips', () => {
    const sequence = { ...createSequence('S'), inPoint: 12, markers: [] };
    expect(snapTargets(sequence, 50, new Set())).toEqual([0, 12, 50]);
  });
});

describe('selection', () => {
  const fixtureSequence = () => {
    const sequence = createSequence('S');
    const clip = (id: string, start: number, extra = {}) => ({
      ...createClip('video', sequence, sequence, { start, duration: 10 }),
      id,
      ...extra,
    });
    return {
      ...sequence,
      videoTracks: [
        { ...sequence.videoTracks[0]!, clips: [clip('a', 0, { linkId: 'L' }), clip('b', 20)] },
        ...sequence.videoTracks.slice(1),
      ],
      audioTracks: [
        { ...sequence.audioTracks[0]!, clips: [clip('m', 0, { linkId: 'L' })] },
        ...sequence.audioTracks.slice(1),
      ],
    };
  };

  it('adds linked clips when linked selection is on', () => {
    const sequence = fixtureSequence();
    expect(expandSelection(sequence, ['a'], true)).toEqual(['a', 'm']);
    expect(expandSelection(sequence, ['a'], false)).toEqual(['a']);
  });

  it('selects forward and backward along tracks', () => {
    const sequence = fixtureSequence();
    expect(trackSelect(sequence, 5, sequence.videoTracks[0]!.id, 'forward')).toEqual(['a', 'b']);
    expect(trackSelect(sequence, 15, null, 'forward')).toEqual(['b']);
    expect(trackSelect(sequence, 15, null, 'backward')).toEqual(['a', 'm']);
  });

  it('marquees clips that overlap the range on the tracks', () => {
    const sequence = fixtureSequence();
    const v1 = new Set([sequence.videoTracks[0]!.id]);
    expect(clipsInRange(sequence, 5, 25, v1)).toEqual(['a', 'b']);
  });
});

describe('rows', () => {
  it('stacks video above a divider and audio below it', () => {
    const sequence = createSequence('S', undefined, null, { video: 2, audio: 1 });
    const layout = trackRows(sequence);
    const labels = layout.rows.map((r) => r.track.name);
    expect(labels).toEqual([
      sequence.videoTracks[1]!.name,
      sequence.videoTracks[0]!.name,
      sequence.audioTracks[0]!.name,
    ]);
    const v1 = layout.rows[1]!;
    expect(rowAt(layout, v1.top + 1)).toBe(1);
    expect(rowAt(layout, layout.divider + 1)).toBe(1);
    expect(rowAt(layout, layout.height + 50)).toBe(2);
    expect(tracksBetween(layout, v1.top + 1, layout.height - 1).size).toBe(2);
  });
});

describe('dropping items', () => {
  it('puts items one after another on matching tracks', () => {
    const { project, media, sequence } = fixture();
    const patch = dropPatch(sequence, 'video', 1);
    expect(patch).toEqual({
      video: sequence.videoTracks[1]!.id,
      audio: sequence.audioTracks[1]!.id,
    });
    const result = dropItems(project, sequence, [media, media], 15, patch, 'overwrite');
    expect(layout(result.sequence)).toEqual([
      [],
      ['clip.mp4 15+300', 'clip.mp4 315+300'],
      [],
      ['clip.mp4 15+300', 'clip.mp4 315+300'],
    ]);
    expect(result.end).toBe(615);
    expect(result.ids).toHaveLength(4);
  });

  it('puts only the video or audio when only that was dragged', () => {
    const { project, media, sequence } = fixture();
    const patch = keepOnly(dropPatch(sequence, 'video', 0), 'audio');
    expect(patch.video).toBeNull();
    const result = dropItems(project, sequence, [media], 0, patch, 'overwrite');
    expect(layout(result.sequence)).toEqual([[], [], ['clip.mp4 0+300'], []]);
    expect(keepOnly(patch, null)).toBe(patch);
  });
});
