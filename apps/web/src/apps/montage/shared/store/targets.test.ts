import { expect, it } from 'vitest';

import { createSequence } from '../model/create';
import { DEFAULT_VIEW } from './store';
import { sourcePatchOf, targetedTracks, toggleTarget } from './targets';

it('targets every track and patches V1 and A1 by default', () => {
  const sequence = createSequence('S');
  expect(targetedTracks(DEFAULT_VIEW, sequence).size).toBe(6);
  expect(sourcePatchOf(DEFAULT_VIEW, sequence)).toEqual({
    video: sequence.videoTracks[0]!.id,
    audio: sequence.audioTracks[0]!.id,
  });
});

it('turns targets off and on and forgets deleted tracks', () => {
  const sequence = createSequence('S');
  const v1 = sequence.videoTracks[0]!.id;
  const targets = toggleTarget(DEFAULT_VIEW, sequence, v1);
  expect(targets).not.toContain(v1);
  const view = {
    ...DEFAULT_VIEW,
    targets: [...targets, 'gone'],
    patch: { video: 'gone', audio: null },
  };
  expect(targetedTracks(view, sequence).size).toBe(5);
  expect(sourcePatchOf(view, sequence)).toEqual({ video: null, audio: null });
});
