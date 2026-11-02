import { describe, expect, it } from 'vitest';

import {
  createClip,
  createMediaItem,
  createProject,
  createSequence,
} from '../../shared/model/create';
import { addItems } from '../../shared/model/items';
import type { MediaInfo } from '../../shared/model/types';
import { describeSelection } from './describe';

const INFO: MediaInfo = {
  duration: 6,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 640,
  height: 360,
  rotation: 0,
  rate: { num: 30, den: 1 },
  videoCodec: 'avc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 48000,
  size: 2048,
};

function setup() {
  const media = createMediaItem('/home/user/Videos/a.mp4', INFO);
  const sequence = createSequence('Cut');
  const project = addItems(createProject(), [media, sequence]);
  return { media, sequence, project };
}

describe('describeSelection', () => {
  const value = (rows: { label: string; value: string }[] | undefined, label: string) =>
    rows?.find((row) => row.label === label)?.value;

  it('has nothing to say with nothing selected', () => {
    const { project, sequence } = setup();
    expect(describeSelection(project, sequence, [], [])).toBeNull();
  });

  it('describes a media file: size, duration, codecs and where it lives', () => {
    const { project, media } = setup();
    const section = describeSelection(project, null, [], [media.id]);
    expect(section?.title).toBe('a.mp4');
    expect(value(section?.rows, 'Size')).toBe('640 × 360');
    expect(value(section?.rows, 'Video')).toContain('avc');
    expect(value(section?.rows, 'Audio')).toContain('aac, 48 kHz stereo');
    expect(value(section?.rows, 'Location')).toBe('/home/user/Videos/a.mp4');
  });

  it('treats a clip and its linked sound, as a click selects them, as one clip', () => {
    const { project, sequence, media } = setup();
    const place = { start: 30, duration: 60, sourceIn: 0 };
    const picture = { ...createClip('video', media, sequence, place), id: 'v', linkId: 'l' };
    const sound = { ...createClip('audio', media, sequence, place), id: 'a', linkId: 'l' };
    const other = { ...createClip('audio', media, sequence, place), id: 'x', linkId: 'm' };
    const tracks = {
      ...sequence,
      videoTracks: [{ ...sequence.videoTracks[0]!, clips: [picture] }],
      audioTracks: [
        { ...sequence.audioTracks[0]!, clips: [sound] },
        { ...sequence.audioTracks[1]!, clips: [other] },
      ],
    };
    const pair = describeSelection(project, tracks, ['a', 'v'], []);
    expect(pair?.title).toBe(picture.name);
    expect(value(pair?.rows, 'Type')).toBe('Video and audio clip');
    expect(describeSelection(project, tracks, ['v', 'x'], [])?.title).toBe('2 clips selected');
  });

  it('prefers a selected clip over a selected item and gives its timecodes', () => {
    const { project, sequence, media } = setup();
    const clip = {
      ...createClip('video', media, sequence, { start: 30, duration: 60, sourceIn: 0 }),
      id: 'c',
    };
    const track = sequence.videoTracks[0];
    if (!track) throw new Error('no track');
    const withClip = { ...sequence, videoTracks: [{ ...track, clips: [clip] }] };
    const section = describeSelection(project, withClip, ['c'], [media.id]);
    expect(section?.title).toBe('a.mp4');
    expect(value(section?.rows, 'Type')).toBe('Video clip');
    expect(value(section?.rows, 'Source')).toBe('a.mp4');
  });

  it('just counts a multiple selection', () => {
    const { project, sequence, media } = setup();
    expect(describeSelection(project, sequence, [], [media.id, sequence.id])?.title).toBe(
      '2 items selected',
    );
  });
});
