import { describe, expect, it } from 'vitest';

import {
  addFrameHold,
  insertFrameHold,
  linkClips,
  replaceClip,
  setSpeed,
  toggleEnabled,
  unlinkClips,
} from './clips';
import { fixture, layout } from './testing';

describe('changing clips', () => {
  it('links and unlinks', () => {
    const { clip, build } = fixture();
    const v = clip('v', 0, 30);
    const a = clip('a', 0, 30, { kind: 'audio' });
    const linked = linkClips(build([[v]], [[a]]), [v.id, a.id]);
    const [lv, la] = [linked.videoTracks[0]!.clips[0]!, linked.audioTracks[0]!.clips[0]!];
    expect(lv.linkId).not.toBeNull();
    expect(lv.linkId).toBe(la.linkId);
    expect(unlinkClips(linked, [v.id]).videoTracks[0]!.clips[0]!.linkId).toBeNull();
  });

  it('turns clips off if any is on', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 30);
    const b = clip('b', 30, 30, { enabled: false });
    const off = toggleEnabled(build([[a, b]]), [a.id, b.id]);
    expect(off.videoTracks[0]!.clips.map((c) => c.enabled)).toEqual([false, false]);
    const on = toggleEnabled(off, [a.id, b.id]);
    expect(on.videoTracks[0]!.clips.map((c) => c.enabled)).toEqual([true, true]);
  });
});

describe('speed', () => {
  it('changes length to show the same source', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 60);
    const fast = setSpeed(build([[a]]), [a.id], { speed: 2, reversed: false, ripple: false });
    expect(layout(fast)[0]).toEqual(['a 0+30']);
    expect(fast.videoTracks[0]!.clips[0]!.speed).toBe(2);
  });

  it('stops at the next clip unless rippling', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 30);
    const sequence = build([[a, clip('b', 40, 30)]]);
    const slow = { speed: 0.5, reversed: false };
    expect(layout(setSpeed(sequence, [a.id], { ...slow, ripple: false }))[0]).toEqual([
      'a 0+40',
      'b 40+30',
    ]);
    expect(layout(setSpeed(sequence, [a.id], { ...slow, ripple: true }))[0]).toEqual([
      'a 0+60',
      'b 70+30',
    ]);
  });
});

describe('frame holds', () => {
  it('freezes the rest of a clip', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 60, { sourceIn: 1 });
    const held = addFrameHold(build([[a]]), a.id, 30);
    expect(layout(held)[0]).toEqual(['a 0+30', 'a 30+30']);
    const hold = held.videoTracks[0]!.clips[1]!;
    expect(hold.speed).toBe(0);
    expect(hold.sourceIn).toBeCloseTo(2);
  });

  it('inserts a frozen segment, pushing the rest along', () => {
    const { clip, build } = fixture();
    const a = clip('a', 0, 60);
    const held = insertFrameHold(build([[a, clip('b', 60, 30)]]), a.id, 30, 15);
    expect(layout(held)[0]).toEqual(['a 0+30', 'a 30+15', 'a 45+30', 'b 75+30']);
    expect(held.videoTracks[0]!.clips[1]!.speed).toBe(0);
  });
});

it('replaces what a clip plays, keeping its place', () => {
  const { media, clip, build } = fixture();
  const a = clip('a', 10, 30, { name: 'old' });
  const replaced = replaceClip(build([[a]]), a.id, { ...media, name: 'new' }, 3);
  const result = replaced.videoTracks[0]!.clips[0]!;
  expect([result.name, result.start, result.duration, result.sourceIn]).toEqual(['new', 10, 30, 3]);
});
