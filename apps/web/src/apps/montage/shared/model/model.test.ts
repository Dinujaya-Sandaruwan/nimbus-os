import { describe, expect, it } from 'vitest';

import { createBin, createClip, createMediaItem, createProject, createSequence } from './create';
import {
  allTracks,
  clipAt,
  findClip,
  isInside,
  itemsIn,
  linkedClips,
  sequenceDuration,
  sourceFrames,
  sourceTime,
  trackLabel,
} from './lookup';
import type { MediaInfo, Project } from './types';

const INFO: MediaInfo = {
  duration: 10,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 1080,
  height: 1920,
  rotation: 90,
  rate: { num: 30, den: 1 },
  videoCodec: 'avc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 48000,
  size: 1000,
};

function setup() {
  const project = createProject();
  const bin = createBin('Footage');
  const media = createMediaItem('/home/user/Videos/beach.mp4', INFO, bin.id);
  const sequence = createSequence('Sequence 01');
  const [v1] = sequence.videoTracks;
  const [a1] = sequence.audioTracks;
  if (!v1 || !a1) throw new Error('no tracks');
  const video = createClip('video', media, sequence, {
    start: 30,
    duration: 60,
    sourceIn: 2,
    linkId: 'l',
  });
  const audio = createClip('audio', media, sequence, {
    start: 30,
    duration: 60,
    sourceIn: 2,
    linkId: 'l',
  });
  v1.clips.push(video);
  a1.clips.push(audio);
  const full: Project = {
    ...project,
    items: { [bin.id]: bin, [media.id]: media, [sequence.id]: sequence },
  };
  return { project: full, bin, media, sequence, video, audio };
}

describe('project model', () => {
  it('names and labels new media from the file', () => {
    const { media } = setup();
    expect(media.name).toBe('beach.mp4');
    expect(media.label).toBe('violet');
  });

  it('gives video clips Motion, Opacity and Time Remapping, centred on the rotated source', () => {
    const { video, audio } = setup();
    expect(video.effects.map((e) => e.type)).toEqual(['motion', 'opacity', 'time-remap']);
    expect(video.effects[0]?.params.position?.value).toEqual([960, 540]);
    expect(video.effects[0]?.params.anchor?.value).toEqual([960, 540]);
    expect(audio.effects.map((e) => e.type)).toEqual(['volume', 'channel-volume', 'panner']);
  });

  it('finds items in bins', () => {
    const { project, bin, media, sequence } = setup();
    expect(itemsIn(project, bin.id)).toEqual([media]);
    expect(
      itemsIn(project, null)
        .map((i) => i.id)
        .sort(),
    ).toEqual([bin.id, sequence.id].sort());
    expect(isInside(project, media.id, bin.id)).toBe(true);
    expect(isInside(project, sequence.id, bin.id)).toBe(false);
  });

  it('finds tracks and clips', () => {
    const { sequence, video, audio } = setup();
    expect(allTracks(sequence).map((t) => trackLabel(sequence, t))).toEqual([
      'V3',
      'V2',
      'V1',
      'A1',
      'A2',
      'A3',
    ]);
    expect(findClip(sequence, audio.id)?.track.kind).toBe('audio');
    expect(linkedClips(sequence, video).map((r) => r.clip.id)).toEqual([video.id, audio.id]);
    expect(sequenceDuration(sequence)).toBe(90);
    const v1 = sequence.videoTracks[0];
    expect(v1 && clipAt(v1, 89)?.id).toBe(video.id);
    expect(v1 && clipAt(v1, 90)).toBeNull();
  });

  it('maps sequence frames to source time', () => {
    const { project, media, sequence, video } = setup();
    expect(sourceTime(video, sequence, 30)).toBe(2);
    expect(sourceTime(video, sequence, 60)).toBe(3);
    expect(sourceTime({ ...video, speed: 2 }, sequence, 60)).toBe(4);
    const reversed = { ...video, reversed: true };
    expect(sourceTime(reversed, sequence, 30)).toBeCloseTo(4 - 1 / 30);
    expect(sourceTime(reversed, sequence, 89)).toBeCloseTo(2);
    expect(sourceFrames(project, media, sequence)).toBe(300);
  });
});
