import { describe, expect, it } from 'vitest';

import { addGraphic } from '../edit/graphics';
import { fixture } from '../edit/testing';
import { getSequence } from '../model/lookup';
import type { ParamValue, Project } from '../model/types';
import { graphicDelta, graphicsAt, insideCorners, layerAnchor, layerAt, toGraphic } from './scene';

function withGraphic(motion?: Record<string, ParamValue>) {
  const { project, sequence } = fixture({ video: 1, audio: 1 });
  const made = addGraphic(
    project,
    sequence.id,
    0,
    [
      { type: 'graphic-shape', values: { width: 400, height: 200 } },
      { type: 'graphic-shape', values: { width: 100, height: 100, position: [1000, 500] } },
    ],
    null,
  );
  if (!made) throw new Error('no graphic');
  let next: Project = made.project;
  if (motion) {
    const seq = getSequence(next, sequence.id)!;
    const track = seq.videoTracks[0]!;
    const clip = track.clips[0]!;
    const effects = clip.effects.map((e) =>
      e.type === 'motion'
        ? {
            ...e,
            params: {
              ...e.params,
              ...Object.fromEntries(
                Object.entries(motion).map(([k, v]) => [k, { value: v, keyframes: null }]),
              ),
            },
          }
        : e,
    );
    const tracks = [{ ...track, clips: [{ ...clip, effects }] }];
    next = { ...next, items: { ...next.items, [seq.id]: { ...seq, videoTracks: tracks } } };
  }
  return { project: next, sequence: getSequence(next, sequence.id)!, clipId: made.clipId };
}

describe('graphicsAt', () => {
  it('places each layer’s box in the sequence, bottom layer first', () => {
    const { project, sequence, clipId } = withGraphic();
    const [graphic] = graphicsAt(project, sequence, 10);
    expect(graphic?.clip.id).toBe(clipId);
    expect(graphic?.layers[0]?.corners).toEqual([
      [760, 440],
      [1160, 440],
      [1160, 640],
      [760, 640],
    ]);
    expect(graphicsAt(project, sequence, 200)).toEqual([]);
  });

  it('follows the graphic’s Motion', () => {
    const { project, sequence } = withGraphic({ position: [960, 540], scale: 50 });
    const [graphic] = graphicsAt(project, sequence, 0);
    expect(graphic?.layers[0]?.corners[0]).toEqual([860, 490]);
    expect(toGraphic(graphic!, [860, 490])).toEqual([760, 440]);
  });

  it('turns a drag on screen into a move in the graphic, and finds a layer’s anchor', () => {
    const { project, sequence } = withGraphic({ position: [960, 540], scale: 50 });
    const [graphic] = graphicsAt(project, sequence, 0);
    expect(graphicDelta(graphic!, [10, -20])).toEqual([20, -40]);
    // The second layer's anchor at (1000, 500) is 40 right and 40 up of the middle, halved.
    expect(layerAnchor(graphic!, graphic!.layers[1]!)).toEqual([980, 520]);
  });
});

describe('layerAt', () => {
  it('picks the topmost layer under a point', () => {
    const { project, sequence, clipId } = withGraphic();
    const graphics = graphicsAt(project, sequence, 0);
    const [bottom, top] = graphics[0]!.layers;
    expect(layerAt(graphics, [1000, 500])).toEqual({ clipId, effectId: top?.effect.id });
    expect(layerAt(graphics, [800, 600])).toEqual({ clipId, effectId: bottom?.effect.id });
    expect(layerAt(graphics, [100, 100])).toBeNull();
    expect(layerAt(graphics, [1000, 500], 'graphic-text')).toBeNull();
  });

  it('tells inside a turned box from outside', () => {
    const diamond: [number, number][] = [
      [0, -10],
      [10, 0],
      [0, 10],
      [-10, 0],
    ];
    expect(insideCorners(diamond, [0, 0])).toBe(true);
    expect(insideCorners(diamond, [8, 8])).toBe(false);
  });
});
