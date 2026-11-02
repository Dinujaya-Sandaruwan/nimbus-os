import { describe, expect, it } from 'vitest';

import { fixture, layout } from '../../shared/edit/testing';
import { bodyDrag, dragEdges, dragLabel, dragResult } from './gestures';

describe('clip drags', () => {
  it('moves linked video up and its audio down', () => {
    const { project, clip, build } = fixture();
    const v = clip('v', 0, 30, { linkId: 'l' });
    const a = clip('a', 0, 30, { kind: 'audio', linkId: 'l' });
    const drag = {
      kind: 'move',
      ids: [v.id, a.id],
      grabbed: 'video',
      mode: 'overwrite',
      copy: false,
    } as const;
    const result = dragResult(project, build([[v]], [[a]]), drag, 10, -1);
    expect(layout(result.sequence)).toEqual([[], ['v 10+30'], [], ['a 10+30']]);
    expect(result.frames).toBe(10);
  });

  it('copies with new ids when duplicating', () => {
    const { project, clip, build } = fixture();
    const v = clip('v', 0, 30);
    const drag = {
      kind: 'move',
      ids: [v.id],
      grabbed: 'video',
      mode: 'overwrite',
      copy: true,
    } as const;
    const result = dragResult(project, build([[v]]), drag, 40, 0);
    expect(layout(result.sequence)[0]).toEqual(['v 0+30', 'v 40+30']);
    expect(result.ids).not.toContain(v.id);
    expect(dragLabel(drag)).toBe('Duplicate');
  });

  it('ripple trims an end, pulling the next clip along', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 60);
    const drag = { kind: 'trim', tool: 'ripple', ids: [a.id], edge: 'end' } as const;
    const sequence = build([[a, clip('b', 60, 30)]]);
    expect(dragEdges(sequence, drag)).toEqual([60]);
    const result = dragResult(project, sequence, drag, -20, 0);
    expect(layout(result.sequence)[0]).toEqual(['a 0+40', 'b 40+30']);
  });

  it('slips the other way to the drag', () => {
    const { project, clip, build } = fixture();
    const a = clip('a', 0, 30, { sourceIn: 2 });
    const result = dragResult(project, build([[a]]), { kind: 'slip', ids: [a.id] }, 30, 0);
    expect(result.sequence.videoTracks[0]!.clips[0]!.sourceIn).toBeCloseTo(1);
  });
});

describe('dragging the middle of a clip', () => {
  it('moves it only with the Selection tool', () => {
    expect(bodyDrag('selection', ['a'], 'video')?.kind).toBe('move');
    expect(bodyDrag('slip', ['a'], 'video')?.kind).toBe('slip');
    expect(bodyDrag('slide', ['a'], 'video')?.kind).toBe('slide');
    for (const tool of ['ripple', 'rolling', 'rate-stretch', 'pen', 'type'] as const) {
      expect(bodyDrag(tool, ['a'], 'video')).toBeNull();
    }
  });
});
