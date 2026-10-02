import { describe, expect, it } from 'vitest';

import { moveClips } from './move';
import {
  extendEdit,
  nextEdit,
  previousEdit,
  rippleTrimToPlayhead,
  splitClipsAt,
  splitTracksAt,
} from './points';
import { fixture, layout } from './testing';
import { rateStretch, rippleTrim, rollEdit, slideClips, slipClips, trimClips } from './trim';

describe('trimming', () => {
  it('trims up to the neighbouring clip and the end of the source', () => {
    const { project, clip, build } = fixture();
    const b = clip('b', 30, 30, { sourceIn: 1 });
    const sequence = build([[clip('a', 0, 20), b, clip('c', 70, 30)]]);
    const head = trimClips(project, sequence, [b.id], 'start', -20);
    expect(head.frames).toBe(-10);
    expect(layout(head.sequence)[0]).toEqual(['a 0+20', 'b 20+40', 'c 70+30']);
    const tail = trimClips(project, sequence, [b.id], 'end', 50);
    expect(tail.frames).toBe(10);
    const source = trimClips(project, sequence, [b.id], 'start', -100);
    expect(source.frames).toBe(-10);
    const alone = build([[clip('x', 60, 30, { sourceIn: 1 })]]);
    expect(
      trimClips(project, alone, [alone.videoTracks[0]!.clips[0]!.id], 'start', -100).frames,
    ).toBe(-30);
  });

  it('ripple trims, moving later clips along', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 30);
    const sequence = build([[a, clip('b', 30, 30)]], [[clip('m', 60, 30, { kind: 'audio' })]]);
    const shorter = rippleTrim(project, sequence, [a.id], 'end', -10);
    expect(layout(shorter.sequence)).toEqual([['a 0+20', 'b 20+30'], [], ['m 50+30'], []]);
    const head = rippleTrim(project, sequence, [a.id], 'start', 10);
    expect(layout(head.sequence)[0]).toEqual(['a 0+20', 'b 20+30']);
    expect(head.sequence.videoTracks[0]!.clips[0]!.sourceIn).toBeCloseTo(10 / 30);
  });

  it('rolls the cut between two clips', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 30);
    const b = clip('b', 30, 30, { sourceIn: 2 });
    const sequence = build([[a, b]]);
    const rolled = rollEdit(project, sequence, [a.id], 'end', 10);
    expect(layout(rolled.sequence)[0]).toEqual(['a 0+40', 'b 40+20']);
    expect(rollEdit(project, sequence, [b.id], 'start', -100).frames).toBe(-29);
  });

  it('slips and slides', () => {
    const { project, clip, build } = fixture();
    const b = clip('b', 30, 30, { sourceIn: 1 });
    const sequence = build([[clip('a', 0, 30), b, clip('c', 60, 30, { sourceIn: 1 })]]);
    const slipped = slipClips(project, sequence, [b.id], 15);
    expect(slipped.sequence.videoTracks[0]!.clips[1]!.sourceIn).toBeCloseTo(1.5);
    expect(slipClips(project, sequence, [b.id], -100).frames).toBe(-30);
    const slid = slideClips(project, sequence, [b.id], 10);
    expect(layout(slid.sequence)[0]).toEqual(['a 0+40', 'b 40+30', 'c 70+20']);
  });

  it('rate stretches, keeping the same source', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 30);
    const sequence = build([[a]]);
    const stretched = rateStretch(sequence, [a.id], 'end', 30);
    const result = stretched.sequence.videoTracks[0]!.clips[0]!;
    expect([result.duration, result.speed]).toEqual([60, 0.5]);
  });
});

describe('moving clips', () => {
  it('moves along and across tracks, overwriting', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 30);
    const sequence = build([[a], [clip('b', 0, 60)]]);
    const moved = moveClips(sequence, [a.id], { frames: 10, videoTracks: 1, audioTracks: 0 });
    expect(layout(moved.sequence)).toEqual([[], ['b 0+10', 'a 10+30', 'b 40+20'], [], []]);
  });

  it('keeps clips on the sequence and on real tracks', () => {
    const { clip, build } = fixture();
    const a = clip('a', 20, 30);
    const moved = moveClips(build([[a]]), [a.id], { frames: -50, videoTracks: 5, audioTracks: 0 });
    expect(moved.move).toEqual({ frames: -20, videoTracks: 1, audioTracks: 0 });
  });

  it('copies with new, linked ids', () => {
    const { clip, build } = fixture();
    const v = clip('v', 0, 30, { linkId: 'L' });
    const a = clip('a', 0, 30, { linkId: 'L', kind: 'audio' });
    const copied = moveClips(
      build([[v]], [[a]]),
      [v.id, a.id],
      { frames: 30, videoTracks: 0, audioTracks: 0 },
      'overwrite',
      true,
    );
    const [cv, ca] = [
      copied.sequence.videoTracks[0]!.clips[1]!,
      copied.sequence.audioTracks[0]!.clips[1]!,
    ];
    expect(layout(copied.sequence)[0]).toEqual(['v 0+30', 'v 30+30']);
    expect(cv.linkId).toBe(ca.linkId);
    expect(cv.linkId).not.toBe('L');
  });
});

describe('edits at the playhead', () => {
  it('adds edits on tracks and to clips', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 60);
    const sequence = build([[a], [clip('b', 0, 60)]]);
    expect(layout(splitTracksAt(sequence, 20, new Set([sequence.videoTracks[1]!.id])))[1]).toEqual([
      'b 0+20',
      'b 20+40',
    ]);
    expect(layout(splitClipsAt(sequence, 20, [a.id]))[0]).toEqual(['a 0+20', 'a 20+40']);
  });

  it('finds edit points', () => {
    const { clip, build } = fixture();
    const sequence = build([[clip('a', 10, 20), clip('b', 40, 20)]]);
    expect(previousEdit(sequence, 35)).toBe(30);
    expect(nextEdit(sequence, 35)).toBe(40);
    expect(nextEdit(sequence, 60)).toBeNull();
  });

  it('ripple trims to the playhead with Q and W', () => {
    const { clip, build } = fixture();
    const sequence = build([[clip('a', 0, 30), clip('b', 30, 30)]]);
    const v1 = new Set([sequence.videoTracks[0]!.id]);
    const q = rippleTrimToPlayhead(sequence, 40, v1, 'previous');
    expect(layout(q.sequence)[0]).toEqual(['a 0+30', 'b 30+20']);
    expect(q.playhead).toBe(30);
    const w = rippleTrimToPlayhead(sequence, 40, v1, 'next');
    expect(layout(w.sequence)[0]).toEqual(['a 0+30', 'b 30+10']);
  });

  it('extends the nearer edge to the playhead', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 30);
    expect(layout(extendEdit(project, build([[a]]), [a.id], 50))[0]).toEqual(['a 0+50']);
  });
});
