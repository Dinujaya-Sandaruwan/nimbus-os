import { describe, expect, it } from 'vitest';

import { createBin, createMediaItem, createProject } from '../../shared/model/create';
import { addItems } from '../../shared/model/items';
import type { Marker, MediaInfo } from '../../shared/model/types';
import { cameraSources, multiCameraSequence, syncPoint } from './multicam';

const INFO: MediaInfo = {
  duration: 10,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 1280,
  height: 720,
  rotation: 0,
  rate: { num: 25, den: 1 },
  videoCodec: 'avc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 48000,
  size: 1000,
};

const marker = (time: number): Marker => ({
  id: `m${String(time)}`,
  time,
  duration: 0,
  name: '',
  comment: '',
  color: 'green',
  type: 'comment',
});

describe('multi-camera source sequences', () => {
  const bin = createBin('Shoot');
  const wide = {
    ...createMediaItem('/v/wide.mp4', INFO, bin.id),
    inPoint: 3,
    markers: [marker(4)],
  };
  const close = {
    ...createMediaItem('/v/close.mp4', { ...INFO, duration: 8 }, bin.id),
    inPoint: 1,
  };
  const photo = createMediaItem('/v/photo.jpg', { ...INFO, still: true });
  const song = createMediaItem('/v/song.mp3', { ...INFO, hasVideo: false });
  const project = addItems(createProject(), [bin, wide, close, photo, song]);

  it('takes video files as angles, in the order selected', () => {
    expect(cameraSources(project, [close.id, photo.id, song.id, wide.id, bin.id])).toEqual([
      close,
      wide,
    ]);
  });

  it('finds each angle’s sync point', () => {
    expect(syncPoint(wide, 'in')).toBe(3);
    expect(syncPoint(wide, 'out')).toBe(10);
    expect(syncPoint(wide, 'marker')).toBe(4);
    // No marker: the start of the file.
    expect(syncPoint(close, 'marker')).toBe(0);
  });

  it('puts each angle whole on its own track with the sync points lined up', () => {
    const made = multiCameraSequence(project, [wide, close], { sync: 'in', audioCamera: 1 });
    const { sequence } = made;
    expect(made.project.items[sequence.id]).toBe(sequence);
    expect(sequence).toMatchObject({
      name: 'wide.mp4 Multicam',
      binId: bin.id,
      multiCamera: true,
      width: 1280,
      rate: { num: 25, den: 1 },
    });
    expect(sequence.videoTracks).toHaveLength(2);
    const [v1, v2] = sequence.videoTracks.map((t) => t.clips[0]);
    // Wide's in point is 3s in and close's 1s, so close starts 2s (50 frames) later.
    expect(v1).toMatchObject({ sourceId: wide.id, start: 0, duration: 250, sourceIn: 0 });
    expect(v2).toMatchObject({ sourceId: close.id, start: 50, duration: 200, sourceIn: 0 });
    // The chosen angle's sound goes on A1.
    expect(sequence.audioTracks[0]?.clips[0]).toMatchObject({ sourceId: close.id, start: 50 });
  });

  it('names a second one apart from the first', () => {
    const once = multiCameraSequence(project, [wide, close], { sync: 'marker', audioCamera: 0 });
    const twice = multiCameraSequence(once.project, [wide], { sync: 'marker', audioCamera: 0 });
    expect(twice.sequence.name).toBe('wide.mp4 Multicam 2');
  });

  it('starts subclips from their own range', () => {
    const sub = { ...wide, id: 'sub', range: { start: 2, end: 6 }, inPoint: null, markers: [] };
    const { sequence } = multiCameraSequence(project, [sub, close], {
      sync: 'marker',
      audioCamera: 0,
    });
    const [v1, v2] = sequence.videoTracks.map((t) => t.clips[0]);
    expect(v1).toMatchObject({ start: 0, sourceIn: 2, duration: 100 });
    expect(v2).toMatchObject({ start: 0, sourceIn: 0 });
    expect(sequence.audioTracks[0]?.clips[0]).toMatchObject({ sourceId: 'sub', sourceIn: 2 });
  });
});
