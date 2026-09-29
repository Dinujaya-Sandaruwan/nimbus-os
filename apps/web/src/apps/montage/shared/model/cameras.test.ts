import { describe, expect, it } from 'vitest';

import { cameraCount, cameraOf, cameraView } from './cameras';
import { createClip, createSequence } from './create';

describe('multi-camera sequences', () => {
  const plain = createSequence('Plain', undefined, null, { video: 3, audio: 1 });
  const multi = { ...plain, multiCamera: true };
  const clip = createClip('video', multi, plain, { start: 0, duration: 10 });

  it('counts a multi-camera sequence’s angles', () => {
    expect(cameraCount(multi)).toBe(3);
    expect(cameraCount(plain)).toBe(0);
    expect(cameraCount(undefined)).toBe(0);
  });

  it('shows Camera 1 until cut to another, within the angles there are', () => {
    expect(cameraOf(clip, multi)).toBe(0);
    expect(cameraOf({ ...clip, camera: 2 }, multi)).toBe(2);
    expect(cameraOf({ ...clip, camera: 5 }, multi)).toBe(2);
    expect(cameraOf(clip, plain)).toBeNull();
  });

  it('turns every other angle’s output off', () => {
    const view = cameraView(multi, 1);
    expect(view.videoTracks.map((t) => t.output)).toEqual([false, true, false]);
    expect(view.videoTracks.map((t) => t.id)).toEqual(multi.videoTracks.map((t) => t.id));
  });
});
