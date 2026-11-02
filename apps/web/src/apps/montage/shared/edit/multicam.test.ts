import { describe, expect, it } from 'vitest';

import { createClip, createSequence } from '../model/create';
import { addItems } from '../model/items';
import { cameraChoices, multiCameraClipAt, setCamera, switchCameraAt } from './multicam';
import { fixture } from './testing';

describe('multi-camera clips', () => {
  const f = fixture();
  const multicam = {
    ...createSequence('Multicam', undefined, null, { video: 3, audio: 1 }),
    multiCamera: true,
  };
  const project = addItems(f.project, [multicam]);
  const angles = {
    ...createClip('video', multicam, f.sequence, { start: 0, duration: 90 }),
    id: 'mc',
    linkId: 'l',
  };
  const sound = {
    ...createClip('audio', multicam, f.sequence, { start: 0, duration: 90 }),
    id: 'mcA',
    linkId: 'l',
  };
  const plain = f.clip('plain', 0, 90);
  const sequence = f.build([[angles], [plain]], [[sound]]);

  it('offers the angles of the selected multi-camera clips', () => {
    expect(cameraChoices(project, [angles])).toBe(3);
    expect(cameraChoices(project, [])).toBe(0);
  });

  it('switches only multi-camera clips to an angle', () => {
    const next = setCamera(project, sequence, ['mc', plain.id], 2);
    expect(next.videoTracks[0]?.clips[0]?.camera).toBe(2);
    expect(next.videoTracks[1]).toBe(sequence.videoTracks[1]);
    expect(setCamera(project, next, ['mc'], 2)).toBe(next);
  });

  it('finds the multi-camera clip on the highest track under the playhead', () => {
    expect(multiCameraClipAt(project, sequence, 30)?.id).toBe('mc');
    expect(multiCameraClipAt(project, sequence, 90)).toBeNull();
  });

  it('cuts the video at the playhead and switches the part after it', () => {
    const next = switchCameraAt(project, sequence, 30, 1, true);
    const clips = next.videoTracks[0]?.clips ?? [];
    expect(clips.map((c) => [c.start, c.duration, c.camera])).toEqual([
      [0, 30, undefined],
      [30, 60, 1],
    ]);
    // The sound plays on uncut.
    expect(next.audioTracks[0]).toBe(sequence.audioTracks[0]);
  });

  it('switches the whole clip at its start or when not cutting', () => {
    expect(switchCameraAt(project, sequence, 0, 1, true).videoTracks[0]?.clips).toHaveLength(1);
    const whole = switchCameraAt(project, sequence, 30, 2, false);
    expect(whole.videoTracks[0]?.clips.map((c) => c.camera)).toEqual([2]);
    expect(switchCameraAt(project, sequence, 30, 0, true)).toBe(sequence);
  });
});
