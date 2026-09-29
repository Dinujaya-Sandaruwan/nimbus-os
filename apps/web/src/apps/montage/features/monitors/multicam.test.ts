import { describe, expect, it } from 'vitest';

import { createClip, createMediaItem, createSequence } from '../../shared/model/create';
import { addItems } from '../../shared/model/items';
import { fixture, INFO } from '../../shared/edit/testing';
import { cameraGrid, gridFrame, gridShape } from './multicam';

describe('the Multi-Camera view', () => {
  const f = fixture();
  const wide = createMediaItem('/v/wide.mp4', INFO);
  const empty = createSequence('Multicam', undefined, null, { video: 3, audio: 1 });
  const multicam = {
    ...empty,
    multiCamera: true,
    rate: { num: 60, den: 1 },
    videoTracks: empty.videoTracks.map((t, i) =>
      i === 0
        ? { ...t, clips: [createClip('video', wide, empty, { start: 0, duration: 600 })] }
        : t,
    ),
  };
  const project = addItems(f.project, [wide, multicam]);
  const clip = {
    ...createClip('video', multicam, f.sequence, { start: 30, duration: 90, sourceIn: 2 }),
    camera: 2,
  };

  it('lays angles out as square as it can', () => {
    expect(gridShape(1)).toEqual({ columns: 1, rows: 1 });
    expect(gridShape(3)).toEqual({ columns: 2, rows: 2 });
    expect(gridShape(5)).toEqual({ columns: 3, rows: 2 });
    expect(gridShape(9)).toEqual({ columns: 3, rows: 3 });
  });

  it('puts one scaled copy of the clip per angle in its cell', () => {
    const grid = cameraGrid(project, clip);
    if (!grid) throw new Error('no grid');
    expect(grid.current).toBe(2);
    // 0.5s into the clip, 2.5s into the multi-camera sequence, at its 60 fps.
    expect(gridFrame(grid, f.sequence, clip, 45)).toBe(150);
    expect(grid.sequence.videoTracks).toHaveLength(3);
    const angles = grid.sequence.videoTracks.map((t) => t.clips[0]);
    expect(angles.map((c) => c?.camera)).toEqual([0, 1, 2]);
    const motion = angles[1]?.effects.find((e) => e.type === 'motion');
    expect(motion?.params.scale?.value).toBe(50);
    expect(motion?.params.position?.value).toEqual([1440, 270]);
    expect(grid.cells.map((c) => [c.name, c.left, c.top])).toEqual([
      ['wide.mp4', 0, 0],
      ['Camera 2', 0.5, 0],
      ['Camera 3', 0, 0.5],
    ]);
  });

  it('has no grid for other clips', () => {
    expect(cameraGrid(project, f.clip('plain', 0, 10))).toBeNull();
  });
});
