import { describe, expect, it } from 'vitest';

import { createMediaItem, createProject } from '../model/create';
import type { MediaInfo, MediaItem } from '../model/types';
import { addItems } from '../model/items';
import { sequenceFromClip } from './new-sequence';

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
  sampleRate: 44100,
  size: 1000,
};

function withItem(item: MediaItem) {
  return addItems(createProject(), [item]);
}

describe('sequenceFromClip', () => {
  it('matches the clip and puts its marked part on V1 and A1, linked', () => {
    const clip = { ...createMediaItem('/v/beach.mp4', INFO), inPoint: 2, outPoint: 6 };
    const { project, sequence } = sequenceFromClip(withItem(clip), clip);
    expect(project.items[sequence.id]).toBe(sequence);
    expect(sequence).toMatchObject({
      name: 'beach.mp4',
      width: 1280,
      height: 720,
      rate: { num: 25, den: 1 },
      sampleRate: 44100,
    });
    const video = sequence.videoTracks[0]?.clips[0];
    const audio = sequence.audioTracks[0]?.clips[0];
    expect(video).toMatchObject({ sourceId: clip.id, start: 0, duration: 100, sourceIn: 2 });
    expect(audio).toMatchObject({ duration: 100, sourceIn: 2 });
    expect(video?.linkId).toBeTruthy();
    expect(video?.linkId).toBe(audio?.linkId);
  });

  it('leaves out the audio or video when only the other was dragged', () => {
    const clip = createMediaItem('/v/beach.mp4', INFO);
    const video = sequenceFromClip(withItem(clip), clip, 'video').sequence;
    expect(video.videoTracks[0]?.clips[0]?.linkId).toBeNull();
    expect(video.audioTracks[0]?.clips).toEqual([]);
    const audio = sequenceFromClip(withItem(clip), clip, 'audio').sequence;
    expect(audio.videoTracks[0]?.clips).toEqual([]);
    expect(audio.audioTracks[0]?.clips).toHaveLength(1);
  });

  it('gives stills the default duration and audio a default picture size', () => {
    const still = createMediaItem('/v/a.png', {
      ...INFO,
      still: true,
      duration: 0,
      hasAudio: false,
      rate: null,
    });
    const fromStill = sequenceFromClip(withItem(still), still).sequence;
    expect(fromStill.videoTracks[0]?.clips[0]?.duration).toBe(150);
    expect(fromStill.audioTracks[0]?.clips).toEqual([]);

    const tone = createMediaItem('/v/tone.wav', {
      ...INFO,
      hasVideo: false,
      width: 0,
      height: 0,
      rate: null,
    });
    const fromTone = sequenceFromClip(withItem(tone), tone).sequence;
    expect(fromTone).toMatchObject({ width: 1920, height: 1080 });
    expect(fromTone.videoTracks[0]?.clips).toEqual([]);
    expect(fromTone.audioTracks[0]?.clips[0]?.linkId).toBeNull();
  });
});
