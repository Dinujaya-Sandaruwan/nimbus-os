/** Small projects for the edit tests: one 10-second clip of media and a 30 fps sequence. */
import { createClip, createMediaItem, createProject, createSequence } from '../model/create';
import type { Clip, MediaInfo, Project, Sequence } from '../model/types';

export const INFO: MediaInfo = {
  duration: 10,
  still: false,
  hasVideo: true,
  hasAudio: true,
  width: 1920,
  height: 1080,
  rotation: 0,
  rate: { num: 30, den: 1 },
  videoCodec: 'avc',
  audioCodec: 'aac',
  channels: 2,
  sampleRate: 48000,
  size: 1000,
};

export function fixture(tracks = { video: 2, audio: 2 }) {
  const media = createMediaItem('/home/user/Videos/clip.mp4', INFO);
  const sequence = createSequence('Sequence 01', undefined, null, tracks);
  const project: Project = {
    ...createProject(),
    items: { [media.id]: media, [sequence.id]: sequence },
  };
  let count = 0;
  /** A clip of the media named `name`; `sourceIn` in seconds. */
  const clip = (
    name: string,
    start: number,
    duration: number,
    extra: Partial<Clip> & { kind?: 'video' | 'audio' } = {},
  ): Clip => {
    const { kind = 'video', ...rest } = extra;
    count++;
    return {
      ...createClip(kind, media, sequence, { start, duration }),
      id: `${name}#${String(count)}`,
      name,
      ...rest,
    };
  };
  /** The sequence with clips on its tracks: `v[0]` is V1, `a[0]` A1. */
  const build = (v: Clip[][], a: Clip[][] = []): Sequence => ({
    ...sequence,
    videoTracks: sequence.videoTracks.map((t, i) => ({ ...t, clips: v[i] ?? [] })),
    audioTracks: sequence.audioTracks.map((t, i) => ({ ...t, clips: a[i] ?? [] })),
  });
  return { project, media, sequence, clip, build };
}

/** Each track's clips as `name start+duration`, V1 first then A1, for compact assertions. */
export function layout(sequence: Sequence): string[][] {
  return [...sequence.videoTracks, ...sequence.audioTracks].map((track) =>
    track.clips.map((c) => `${c.name} ${String(c.start)}+${String(c.duration)}`),
  );
}
