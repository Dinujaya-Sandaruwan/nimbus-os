import { describe, expect, it } from 'vitest';

import { createMarker } from '../../shared/edit/markers';
import { fixture } from '../../shared/edit/testing';
import { DEFAULT_SEQUENCE } from '../../shared/model/create';
import {
  addSequence,
  applySettings,
  canChangeRate,
  frameSize,
  nextSequenceName,
  presetFor,
} from './sequences';

describe('sequence settings', () => {
  it('names new sequences Sequence 01, 02… in their bin', () => {
    const { project } = fixture();
    expect(nextSequenceName(project, null)).toBe('Sequence 02');
    const { project: more, sequence } = addSequence(
      project,
      'Sequence 02',
      DEFAULT_SEQUENCE,
      null,
      { video: 2, audio: 4 },
    );
    expect(nextSequenceName(more, null)).toBe('Sequence 03');
    expect(nextSequenceName(more, 'bin')).toBe('Sequence 01');
    expect([sequence.videoTracks.length, sequence.audioTracks.length]).toEqual([2, 4]);
    expect(more.items[sequence.id]).toBe(sequence);
  });

  it('finds the preset matching the settings', () => {
    expect(presetFor(DEFAULT_SEQUENCE)?.id).toBe('1080p30');
    expect(presetFor({ ...DEFAULT_SEQUENCE, rate: { num: 30000, den: 1001 } })?.id).toBe('1080p29');
    expect(presetFor({ ...DEFAULT_SEQUENCE, width: 1000 })).toBeNull();
  });

  it('keeps frame sizes even and in range', () => {
    expect([frameSize(1081), frameSize(3), frameSize(99999), frameSize(NaN)]).toEqual([
      1082, 16, 8192, 16,
    ]);
  });

  it('changes the frame rate only while the sequence is empty', () => {
    const { clip, build, sequence } = fixture();
    const fps25 = { ...DEFAULT_SEQUENCE, rate: { num: 25, den: 1 } };
    expect(canChangeRate(sequence)).toBe(true);
    expect(applySettings(sequence, 'Edit', fps25)).toMatchObject({
      name: 'Edit',
      rate: fps25.rate,
    });
    const busy = build([[clip('a', 0, 30)]]);
    expect(canChangeRate(busy)).toBe(false);
    expect(canChangeRate({ ...sequence, markers: [createMarker(3)] })).toBe(false);
    const resized = applySettings(busy, '', { ...fps25, width: 1280, height: 720 });
    expect([resized.name, resized.width, resized.rate]).toEqual([busy.name, 1280, busy.rate]);
    expect(applySettings(busy, busy.name, { ...DEFAULT_SEQUENCE })).toBe(busy);
  });
});
