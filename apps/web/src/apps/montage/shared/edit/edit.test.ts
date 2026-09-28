import { describe, expect, it } from 'vitest';

import { clearRange, splitClip, trimHead, trimRoom, trimTail } from './cut';
import { extract, insertSpace, lift, placeClips } from './place';
import { closeGap, gapAt, rippleDelete } from './remove';
import { idRemapper } from './sequence';
import { fixture, layout } from './testing';

describe('cutting clips', () => {
  it('trims heads and tails, moving the source in point with the head', () => {
    const { clip, sequence } = fixture();
    const c = clip('a', 30, 60, { sourceIn: 1 });
    const head = trimHead(c, 15, sequence);
    expect([head.start, head.duration, head.sourceIn]).toEqual([45, 45, 1.5]);
    const tail = trimTail(c, 15, sequence);
    expect([tail.start, tail.duration, tail.sourceIn]).toEqual([30, 45, 1]);
  });

  it('trims reversed clips from the other end of the source', () => {
    const { clip, sequence } = fixture();
    const c = clip('a', 0, 60, { sourceIn: 1, reversed: true });
    expect(trimHead(c, 30, sequence).sourceIn).toBe(1);
    expect(trimTail(c, 30, sequence).sourceIn).toBe(2);
  });

  it('splits a clip, linking the right-hand pieces to each other', () => {
    const { clip, sequence } = fixture();
    const links = idRemapper();
    const v = clip('v', 0, 60, { linkId: 'L' });
    const a = clip('a', 0, 60, { linkId: 'L', kind: 'audio' });
    const [vl, vr] = splitClip(v, 20, sequence, links) ?? [];
    const [al, ar] = splitClip(a, 20, sequence, links) ?? [];
    expect(vl?.linkId).toBe('L');
    expect(vr?.linkId).not.toBe('L');
    expect(vr?.linkId).toBe(ar?.linkId);
    expect(al?.duration).toBe(20);
    expect(vr?.sourceIn).toBeCloseTo(20 / 30);
    expect(splitClip(v, 0, sequence, links)).toBeNull();
  });

  it('keeps transitions on the outer ends of a split clip', () => {
    const { clip, sequence } = fixture();
    const fade = {
      id: 't',
      type: 'cross-dissolve',
      duration: 10,
      offset: 0,
      reversed: false,
      params: {},
    };
    const c = clip('c', 0, 60, { transitionIn: fade, transitionOut: { ...fade, id: 'u' } });
    const [left, right] = splitClip(c, 20, sequence, idRemapper()) ?? [];
    expect([left?.transitionIn?.id, left?.transitionOut]).toEqual(['t', null]);
    expect([right?.transitionIn, right?.transitionOut?.id]).toEqual([null, 'u']);
  });

  it('clears a stretch of a track', () => {
    const { clip, build } = fixture();
    const sequence = build([[clip('a', 0, 30), clip('b', 30, 30), clip('c', 60, 90)]]);
    const track = sequence.videoTracks[0]!;
    const cleared = clearRange(track, 20, 70, sequence, idRemapper());
    expect(cleared.clips.map((c) => [c.name, c.start, c.duration])).toEqual([
      ['a', 0, 20],
      ['c', 70, 80],
    ]);
    const inside = clearRange(track, 70, 80, sequence, idRemapper());
    expect(inside.clips.map((c) => [c.name, c.start, c.duration])).toEqual([
      ['a', 0, 30],
      ['b', 30, 30],
      ['c', 60, 10],
      ['c', 80, 70],
    ]);
  });

  it('knows how far each end can be dragged out', () => {
    const { project, clip, sequence } = fixture();
    expect(trimRoom(project, sequence, clip('a', 0, 60, { sourceIn: 2 }))).toEqual({
      head: 60,
      tail: 180,
    });
    expect(trimRoom(project, sequence, clip('a', 0, 60, { sourceIn: 2, speed: 2 }))).toEqual({
      head: 30,
      tail: 60,
    });
    expect(trimRoom(project, sequence, clip('a', 0, 60, { sourceIn: 2, reversed: true }))).toEqual({
      head: 180,
      tail: 60,
    });
  });
});

describe('placing clips', () => {
  it('overwrites what a clip lands on', () => {
    const { clip, build } = fixture();
    const sequence = build([[clip('a', 0, 60)]]);
    const v1 = sequence.videoTracks[0]!.id;
    const next = placeClips(sequence, [{ trackId: v1, clip: clip('b', 20, 10) }], 'overwrite');
    expect(layout(next)[0]).toEqual(['a 0+20', 'b 20+10', 'a 30+30']);
  });

  it('inserts, pushing later clips along on sync-locked tracks', () => {
    const { clip, build } = fixture();
    const sequence = build([[clip('a', 0, 60)]], [[clip('m', 0, 90, { kind: 'audio' })]]);
    const v1 = sequence.videoTracks[0]!.id;
    const next = placeClips(sequence, [{ trackId: v1, clip: clip('b', 30, 10) }], 'insert');
    expect(layout(next)).toEqual([['a 0+30', 'b 30+10', 'a 40+30'], [], ['m 0+30', 'm 40+60'], []]);
  });

  it('leaves tracks without sync lock alone when inserting', () => {
    const { clip, build } = fixture();
    let sequence = build([[clip('a', 0, 60)]], [[clip('m', 0, 90, { kind: 'audio' })]]);
    sequence = {
      ...sequence,
      audioTracks: sequence.audioTracks.map((t) => ({ ...t, syncLock: false })),
    };
    const next = insertSpace(sequence, 30, 10, new Set([sequence.videoTracks[0]!.id]));
    expect(layout(next)[2]).toEqual(['m 0+90']);
  });

  it('lifts and extracts a range', () => {
    const { clip, build } = fixture();
    const sequence = build(
      [[clip('a', 0, 60), clip('b', 60, 30)]],
      [[clip('m', 0, 90, { kind: 'audio' })]],
    );
    const v1 = new Set([sequence.videoTracks[0]!.id]);
    expect(layout(lift(sequence, 30, 70, v1))).toEqual([['a 0+30', 'b 70+20'], [], ['m 0+90'], []]);
    expect(layout(extract(sequence, 30, 70, v1))).toEqual([
      ['a 0+30', 'b 30+20'],
      [],
      ['m 0+30', 'm 30+20'],
      [],
    ]);
  });
});

describe('removing clips and gaps', () => {
  it('ripple deletes clips, closing the gap on synced tracks', () => {
    const { clip, build } = fixture();
    const b = clip('b', 30, 30);
    const sequence = build(
      [[clip('a', 0, 30), b, clip('c', 60, 30)]],
      [[clip('m', 70, 20, { kind: 'audio' })]],
    );
    const { sequence: next, held } = rippleDelete(sequence, [b.id]);
    expect(held).toBe(false);
    expect(layout(next)).toEqual([['a 0+30', 'c 30+30'], [], ['m 40+20'], []]);
  });

  it('holds a ripple back when a sync-locked track has something in the way', () => {
    const { clip, build } = fixture();
    const b = clip('b', 30, 30);
    const sequence = build(
      [[clip('a', 0, 30), b, clip('c', 60, 30)]],
      [[clip('m', 0, 90, { kind: 'audio' })]],
    );
    const { sequence: next, held } = rippleDelete(sequence, [b.id]);
    expect(held).toBe(true);
    expect(layout(next)[0]).toEqual(['a 0+30', 'c 60+30']);
  });

  it('finds and closes gaps', () => {
    const { clip, build } = fixture();
    const sequence = build([[clip('a', 0, 30), clip('b', 50, 30)]]);
    const v1 = sequence.videoTracks[0]!;
    expect(gapAt(v1, 40)).toEqual({ from: 30, to: 50 });
    expect(gapAt(v1, 10)).toBeNull();
    expect(gapAt(v1, 90)).toBeNull();
    expect(layout(closeGap(sequence, v1.id, 40).sequence)[0]).toEqual(['a 0+30', 'b 30+30']);
  });
});
