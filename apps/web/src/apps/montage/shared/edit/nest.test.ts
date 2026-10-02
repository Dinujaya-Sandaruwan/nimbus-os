import { expect, it } from 'vitest';

import { getSequence } from '../model/lookup';
import { nestClips } from './nest';
import { fixture, layout } from './testing';

it('nests clips into a new sequence and puts it in their place', () => {
  const { project, clip, build } = fixture();
  const v = clip('v', 10, 20);
  const t = clip('t', 20, 20);
  const a = clip('a', 10, 20, { kind: 'audio' });
  const sequence = build([[clip('keep', 0, 10), v], [t]], [[a]]);
  const result = nestClips(project, sequence, [v.id, t.id, a.id])!;
  expect(layout(result.nested)).toEqual([['v 0+20'], ['t 10+20'], ['a 0+20'], []]);
  const outer = getSequence(result.project, sequence.id)!;
  expect(layout(outer)).toEqual([
    ['keep 0+10', 'Nested Sequence 10+30'],
    [],
    ['Nested Sequence 10+30'],
    [],
  ]);
  const [nv, na] = [outer.videoTracks[0]!.clips[1]!, outer.audioTracks[0]!.clips[0]!];
  expect(nv.sourceId).toBe(result.nested.id);
  expect(nv.linkId).toBe(na.linkId);
  expect(result.nested.id).not.toBe(sequence.id);
  expect(result.project.items[result.nested.id]).toBe(result.nested);
});
