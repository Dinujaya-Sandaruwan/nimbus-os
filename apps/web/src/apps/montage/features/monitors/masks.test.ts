import { describe, expect, it } from 'vitest';

import { addMask, setParam } from '../../shared/edit/effects';
import { putSequence } from '../../shared/edit/sequence';
import { fixture } from '../../shared/edit/testing';
import { findClip } from '../../shared/model/lookup';
import type { Mask } from '../../shared/model/types';
import {
  clipMatrix,
  drawnPath,
  flatPath,
  maskMoved,
  pointAdded,
  pointDragged,
  pointRemoved,
  shownMask,
  type ShownMask,
} from './masks';

/** A clip at half size, centred, with one mask of `shape` on its Opacity. */
function masked(shape: Mask['shape']) {
  const { project, clip, build } = fixture();
  const top = clip('top', 0, 100);
  const motion = top.effects.find((e) => e.type === 'motion')?.id ?? '';
  const opacity = top.effects.find((e) => e.type === 'opacity')?.id ?? '';
  let sequence = setParam(build([[top]]), top.id, motion, 'scale', 50, 0);
  sequence = addMask(project, sequence, top.id, opacity, shape);
  const found = findClip(sequence, top.id)?.clip.effects.find((e) => e.id === opacity);
  const ref = { clipId: top.id, effectId: opacity, maskId: found?.masks[0]?.id ?? '' };
  const shown = shownMask(putSequence(project, sequence), sequence, 10, ref);
  if (!shown) throw new Error('The mask should show.');
  return { project: putSequence(project, sequence), sequence, ref, shown };
}

const round = (points: [number, number][] | null | undefined) =>
  points && flatPath(points).map(Math.round);

describe('mask editing', () => {
  it('places a mask’s points through its clip’s Motion', () => {
    const { shown } = masked('rectangle');
    expect(shown.path).toEqual([
      [640, 360],
      [1280, 360],
      [1280, 720],
      [640, 720],
    ]);
    expect(shown.handles).toEqual([
      [800, 450],
      [1120, 450],
      [1120, 630],
      [800, 630],
    ]);
    expect(shown.outline).toEqual(shown.handles);
  });

  it('draws an ellipse round its box, and hides it off the clip', () => {
    const { project, sequence, ref, shown } = masked('ellipse');
    expect(shown.outline.length).toBeGreaterThan(8);
    expect(shown.outline[0]).toEqual([1120, 540]);
    expect(shownMask(project, sequence, 500, ref)).toBeNull();
  });

  it('drags a box’s corner with the opposite one fixed', () => {
    const { shown } = masked('rectangle');
    // The top left corner, past the bottom right one: the box flips.
    expect(round(pointDragged(shown, 0, [1200, 700]))).toEqual([
      1280, 720, 1440, 720, 1440, 860, 1280, 860,
    ]);
  });

  it('drags one point of a path', () => {
    const { shown } = masked('path');
    expect(round(pointDragged(shown, 1, [1130, 440]))).toEqual([
      640, 360, 1300, 340, 1280, 720, 640, 720,
    ]);
  });

  it('moves the whole mask by a drag', () => {
    const { shown } = masked('ellipse');
    expect(round(maskMoved(shown, [900, 500], [910, 480]))).toEqual([
      660, 320, 1300, 320, 1300, 680, 660, 680,
    ]);
  });

  it('adds a point on the edge clicked near, and removes points down to three', () => {
    const { shown } = masked('path');
    expect(pointAdded(shown, [960, 300], 8)).toBeNull();
    const added = pointAdded(shown, [960, 453], 8);
    expect(added?.index).toBe(1);
    expect(round(added?.path)).toEqual([640, 360, 960, 360, 1280, 360, 1280, 720, 640, 720]);
    const four: ShownMask = { ...shown, path: added!.path };
    expect(round(pointRemoved(four, 1))).toEqual(round(shown.path));
    expect(pointRemoved({ ...shown, path: shown.path.slice(1) }, 0)).toBeNull();
    expect(pointAdded(masked('rectangle').shown, [960, 450], 8)).toBeNull();
  });

  it('takes a path clicked on the sequence back into the clip’s pixels', () => {
    const { project, sequence, ref } = masked('path');
    const matrix = clipMatrix(project, sequence, 10, ref.clipId);
    expect(matrix).not.toBeNull();
    const clicked: [number, number][] = [
      [800, 450],
      [1120, 450],
      [960, 630],
    ];
    expect(drawnPath(clicked, matrix!)).toEqual([640, 360, 1280, 360, 960, 720]);
    expect(drawnPath(clicked.slice(1), matrix!)).toBeNull();
    expect(clipMatrix(project, sequence, 500, ref.clipId)).toBeNull();
  });
});
