import { describe, expect, it } from 'vitest';

import {
  createBin,
  createClip,
  createMediaItem,
  createProject,
  createSequence,
} from '../../shared/model/create';
import type { MediaInfo, Project, Sequence } from '../../shared/model/types';
import { addItems, uniqueName } from '../../shared/model/items';
import { countUses, deleteItems, moveItems, newBin, renameItem, setLabel } from './items';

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
  const footage = createBin('Footage');
  const nested = createBin('Day 1', footage.id);
  const media = createMediaItem('/home/user/beach.mp4', INFO, nested.id);
  const other = createMediaItem('/home/user/city.mp4', INFO);
  const base = createSequence('Sequence 01');
  const [v1] = base.videoTracks;
  if (!v1) throw new Error('no V1');
  const sequence: Sequence = {
    ...base,
    videoTracks: base.videoTracks.map((track) =>
      track === v1
        ? {
            ...track,
            clips: [
              createClip('video', media, base, { start: 0, duration: 30 }),
              createClip('video', other, base, { start: 30, duration: 30 }),
            ],
          }
        : track,
    ),
  };
  const project = addItems(createProject(), [footage, nested, media, other, sequence]);
  return { project, footage, nested, media, other, sequence };
}

const clipsOn = (project: Project, id: string) => {
  const item = project.items[id];
  return item?.kind === 'sequence' ? (item.videoTracks[0]?.clips.length ?? 0) : -1;
};

describe('project items', () => {
  it('numbers names already used in the bin', () => {
    const { project, footage } = setup();
    expect(uniqueName(project, 'Footage', null)).toBe('Footage 2');
    expect(uniqueName(project, 'Footage', footage.id)).toBe('Footage');
    const { project: next, bin } = newBin(project, null);
    expect(bin.name).toBe('New Bin');
    expect(newBin(next, null).bin.name).toBe('New Bin 2');
  });

  it('renames and labels without touching unchanged items', () => {
    const { project, media, other } = setup();
    const renamed = renameItem(project, media.id, '  Beach  ');
    expect(renamed.items[media.id]?.name).toBe('Beach');
    expect(renameItem(project, media.id, '   ')).toBe(project);
    const labelled = setLabel(project, [media.id, other.id], 'rose');
    expect(labelled.items[media.id]?.label).toBe('rose');
    expect(setLabel(labelled, [media.id], 'rose')).toBe(labelled);
  });

  it('won’t move a bin inside itself', () => {
    const { project, footage, nested, other } = setup();
    const moved = moveItems(project, [footage.id, other.id], nested.id);
    expect(moved.items[footage.id]?.binId).toBeNull();
    expect(moved.items[other.id]?.binId).toBe(nested.id);
  });

  it('deletes bins with their contents and the clips that played them', () => {
    const { project, footage, nested, media, other, sequence } = setup();
    expect(countUses(project, new Set([media.id]))).toBe(1);
    const next = deleteItems(project, [footage.id]);
    expect(Object.keys(next.items).sort()).toEqual([other.id, sequence.id].sort());
    expect(next.items[nested.id]).toBeUndefined();
    expect(clipsOn(next, sequence.id)).toBe(1);
  });
});
