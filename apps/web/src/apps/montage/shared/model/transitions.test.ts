import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import { transitionAt, transitionProgress, transitionSpans } from './transitions';
import type { Transition } from './types';

const dissolve = (duration: number, offset: number): Transition => ({
  id: 't',
  type: 'cross-dissolve',
  duration,
  offset,
  reversed: false,
  params: {},
});

describe('transitionSpans', () => {
  it('mixes two clips that meet, centred on the cut', () => {
    const { clip, build } = fixture();
    const a = clip('A', 0, 60);
    const b = clip('B', 60, 60, { transitionIn: dissolve(30, 15) });
    const [span] = transitionSpans(build([[a, b]]).videoTracks[0]!);
    expect(span).toMatchObject({ from: a, to: b, cut: 60, start: 45, end: 75, side: 'in' });
  });

  it('fades a clip in on its own after a gap, starting at its first frame', () => {
    const { clip, build } = fixture();
    const b = clip('B', 30, 60, { transitionIn: dissolve(20, 10) });
    const [span] = transitionSpans(build([[b]]).videoTracks[0]!);
    expect(span).toMatchObject({ from: null, to: b, start: 30, end: 50 });
  });

  it('fades a clip out at its end unless the next clip has a transition in', () => {
    const { clip, build } = fixture();
    const a = clip('A', 0, 60, { transitionOut: dissolve(20, 20) });
    const b = clip('B', 60, 60);
    expect(transitionSpans(build([[a, b]]).videoTracks[0]!)).toMatchObject([
      { from: a, to: null, start: 40, end: 60, side: 'out' },
    ]);
    const c = { ...b, transitionIn: dissolve(10, 5) };
    expect(transitionSpans(build([[a, c]]).videoTracks[0]!)).toMatchObject([
      { from: a, to: c, start: 55, end: 65 },
    ]);
  });

  it('keeps spans inside the clips they join', () => {
    const { clip, build } = fixture();
    const a = clip('A', 50, 10);
    const b = clip('B', 60, 5, { transitionIn: dissolve(40, 20) });
    const [span] = transitionSpans(build([[a, b]]).videoTracks[0]!);
    expect(span).toMatchObject({ start: 50, end: 65 });
  });
});

describe('transitionAt and transitionProgress', () => {
  it('finds the transition playing at a frame and how far through it is', () => {
    const { clip, build } = fixture();
    const track = build([[clip('A', 0, 60), clip('B', 60, 60, { transitionIn: dissolve(10, 5) })]])
      .videoTracks[0]!;
    expect(transitionAt(track, 54)).toBeNull();
    const span = transitionAt(track, 55)!;
    expect(transitionProgress(span, 55)).toBeCloseTo(0.05);
    expect(transitionProgress(span, 64)).toBeCloseTo(0.95);
    expect(transitionAt(track, 65)).toBeNull();
  });
});
