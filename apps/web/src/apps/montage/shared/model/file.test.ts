import { describe, expect, it } from 'vitest';

import { createBin, createClip, createMediaItem, createProject, createSequence } from './create';
import { parseProject, serializeProject } from './file';
import type { MediaInfo, Project } from './types';

const INFO: MediaInfo = {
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

function setup() {
  const bin = createBin('Footage');
  const media = createMediaItem('/home/user/Videos/beach.mp4', INFO, bin.id);
  const base = createSequence('Sequence 01');
  const clip = createClip('video', media, base, { start: 0, duration: 60 });
  const sequence = {
    ...base,
    videoTracks: base.videoTracks.map((t, i) => (i === 0 ? { ...t, clips: [clip] } : t)),
  };
  const project: Project = {
    ...createProject(),
    items: { [bin.id]: bin, [media.id]: media, [sequence.id]: sequence },
  };
  return { project, sequence, media };
}

describe('.montage files', () => {
  it('reads back what it wrote, with the open Timelines', () => {
    const { project, sequence } = setup();
    const session = {
      openSequences: [sequence.id],
      activeSequenceId: sequence.id,
      views: { [sequence.id]: { playhead: 42, zoom: 3, scroll: 100 } },
    };
    const read = parseProject(serializeProject({ project, session }));
    expect(read.project).toEqual(project);
    expect(read.session).toEqual(session);
  });

  it('turns away files that aren’t projects, or are from a newer Montage', () => {
    expect(() => parseProject('not json')).toThrow('isn’t a Montage project');
    expect(() => parseProject('{"format":"other"}')).toThrow('isn’t a Montage project');
    expect(() => parseProject('{"format":"nimbus-montage","version":9,"project":{}}')).toThrow(
      'newer version',
    );
  });

  it('turns away a damaged project', () => {
    const { project, media } = setup();
    const text = (items: unknown) =>
      JSON.stringify({ format: 'nimbus-montage', version: 1, project: { ...project, items } });
    expect(() => parseProject(text([]))).toThrow('damaged');
    expect(() => parseProject(text({ ...project.items, x: { ...media } }))).toThrow('damaged');
    expect(() => parseProject(text({ [media.id]: { ...media, binId: 'missing' } }))).toThrow(
      'damaged',
    );
  });

  it('gives sequences saved before captions no caption tracks', () => {
    const { project, sequence } = setup();
    const { captionTracks: _, ...old } = sequence;
    const text = JSON.stringify({
      format: 'nimbus-montage',
      version: 1,
      project: { ...project, items: { ...project.items, [sequence.id]: old } },
    });
    const read = parseProject(text).project.items[sequence.id];
    expect(read?.kind === 'sequence' && read.captionTracks).toEqual([]);
  });

  it('gives video clips saved before Time Remapping a 100% Speed', () => {
    const { project, sequence } = setup();
    const old = {
      ...sequence,
      videoTracks: sequence.videoTracks.map((t) => ({
        ...t,
        clips: t.clips.map((c) => ({
          ...c,
          effects: c.effects.filter((e) => e.type !== 'time-remap'),
        })),
      })),
    };
    const text = JSON.stringify({
      format: 'nimbus-montage',
      version: 1,
      project: { ...project, items: { ...project.items, [sequence.id]: old } },
    });
    const read = parseProject(text).project.items[sequence.id];
    const clip = read?.kind === 'sequence' ? read.videoTracks[0]?.clips[0] : undefined;
    expect(clip?.effects.map((e) => e.type)).toEqual(['motion', 'opacity', 'time-remap']);
    expect(clip?.effects[2]?.params.speed?.value).toBe(100);
  });

  it('fills in settings and drops Timelines that point nowhere', () => {
    const { project, sequence, media } = setup();
    const read = parseProject(
      JSON.stringify({
        format: 'nimbus-montage',
        version: 1,
        project: {
          items: project.items,
          settings: { stillDuration: 3, videoTransitionDuration: -1 },
        },
        session: {
          openSequences: ['gone', media.id, sequence.id],
          activeSequenceId: 'gone',
          views: { gone: { playhead: 1, zoom: 1, scroll: 0 }, [sequence.id]: { playhead: 'x' } },
        },
      }),
    );
    expect(read.project.settings).toEqual({
      stillDuration: 3,
      videoTransitionDuration: 1,
      audioTransitionDuration: 1,
    });
    expect(read.session).toEqual({
      openSequences: [sequence.id],
      activeSequenceId: sequence.id,
      views: {},
    });
  });
});
