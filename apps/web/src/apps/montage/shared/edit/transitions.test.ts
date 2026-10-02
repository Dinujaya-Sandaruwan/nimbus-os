import { describe, expect, it } from 'vitest';

import type { Sequence, Transition } from '../model/types';
import { fixture } from './testing';
import {
  alignmentOf,
  applyDefaultTransition,
  applyTransition,
  clipEdges,
  edgesAt,
  findTransition,
  removeTransitions,
  setTransitionAlignment,
  setTransitionDuration,
} from './transitions';

const dissolve = (duration = 30, offset = 15): Transition => ({
  id: 'x',
  type: 'cross-dissolve',
  duration,
  offset,
  reversed: false,
  params: {},
});

function setup() {
  const f = fixture();
  const a = f.clip('a', 0, 60);
  const b = f.clip('b', 60, 60);
  const c = f.clip('c', 200, 40);
  const sound = f.clip('s', 0, 60, { kind: 'audio' });
  const sequence = f.build([[a, b, c]], [[sound]]);
  return { ...f, sequence, a, b, c, sound };
}

const v1 = (sequence: Sequence) => sequence.videoTracks[0]!.clips;

describe('applyTransition', () => {
  it('puts a cut transition on the incoming clip from either side', () => {
    const { sequence, a, b } = setup();
    for (const edge of [
      { clipId: a.id, side: 'out' as const },
      { clipId: b.id, side: 'in' as const },
    ]) {
      const [, into] = v1(applyTransition(sequence, edge, dissolve()));
      expect(into?.transitionIn?.id).toBe('x');
    }
  });

  it('replaces the outgoing clip’s own transition out at a cut', () => {
    const { sequence, a, b } = setup();
    const faded = applyTransition(sequence, { clipId: a.id, side: 'out' }, dissolve());
    const withOut = {
      ...faded,
      videoTracks: faded.videoTracks.map((t, i) =>
        i === 0
          ? {
              ...t,
              clips: t.clips.map((c) => (c.id === a.id ? { ...c, transitionOut: dissolve() } : c)),
            }
          : t,
      ),
    };
    const [out] = v1(applyTransition(withOut, { clipId: b.id, side: 'in' }, dissolve()));
    expect(out?.transitionOut).toBeNull();
  });

  it('keeps one-sided transitions at a lone edge, and refuses the wrong kind of track', () => {
    const { sequence, c, sound } = setup();
    const next = applyTransition(sequence, { clipId: c.id, side: 'out' }, dissolve());
    expect(v1(next)[2]?.transitionOut?.id).toBe('x');
    expect(applyTransition(sequence, { clipId: sound.id, side: 'in' }, dissolve())).toBe(sequence);
  });
});

describe('changing transitions', () => {
  it('finds, resizes, realigns and removes them', () => {
    const { sequence, b } = setup();
    let next = applyTransition(sequence, { clipId: b.id, side: 'in' }, dissolve());
    expect(findTransition(next, 'x')?.clip.id).toBe(b.id);

    next = setTransitionDuration(next, 'x', 20);
    expect(findTransition(next, 'x')?.transition).toMatchObject({ duration: 20, offset: 10 });

    next = setTransitionAlignment(next, 'x', 'end');
    expect(alignmentOf(findTransition(next, 'x')!.transition)).toBe('end');
    // Ending at the cut, all of it is on the 60-frame outgoing clip.
    next = setTransitionDuration(next, 'x', 90);
    expect(findTransition(next, 'x')?.transition).toMatchObject({ duration: 60, offset: 60 });

    expect(findTransition(removeTransitions(next, ['x']), 'x')).toBeNull();
  });
});

describe('default transitions', () => {
  it('finds the edges at a frame and the edges of clips', () => {
    const { sequence, a, b, sound } = setup();
    expect(edgesAt(sequence.videoTracks, 60)).toEqual([
      { clipId: a.id, side: 'out' },
      { clipId: b.id, side: 'in' },
    ]);
    expect(edgesAt(sequence.audioTracks, 60)).toEqual([{ clipId: sound.id, side: 'out' }]);
    expect(clipEdges([a.id])).toHaveLength(2);
  });

  it('centres the default on cuts and fits lone edges, once per edit point', () => {
    const { project, sequence, a, b, c } = setup();
    const next = applyDefaultTransition(
      project,
      sequence,
      'video',
      [...clipEdges([a.id, b.id]), ...clipEdges([c.id])],
      'cross-dissolve',
    );
    const [first, second, third] = v1(next);
    expect(first?.transitionIn).toMatchObject({ duration: 30, offset: 0 });
    expect(first?.transitionOut).toBeNull();
    expect(second?.transitionIn).toMatchObject({ duration: 30, offset: 15 });
    expect(second?.transitionOut).toMatchObject({ duration: 30, offset: 30 });
    expect(third?.transitionIn?.duration).toBe(30);
  });
});
