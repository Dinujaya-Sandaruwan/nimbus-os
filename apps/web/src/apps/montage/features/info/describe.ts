/** What the Info panel says about the selection, as label and value rows. */
import { formatBytes } from '@/lib/format';

import { findClip, getSource, sourceDuration } from '../../shared/model/lookup';
import type { Id, MediaInfo, Project, ProjectItem, Sequence } from '../../shared/model/types';
import { formatClock, formatTimecode, frameRateLabel } from '../../shared/time';

export interface InfoRow {
  label: string;
  value: string;
}

export interface InfoSection {
  title: string;
  rows: InfoRow[];
}

function codecs(info: MediaInfo): InfoRow[] {
  const rows: InfoRow[] = [];
  if (info.hasVideo && !info.still) {
    const rate = info.rate ? `, ${frameRateLabel(info.rate)} fps` : '';
    rows.push({ label: 'Video', value: `${info.videoCodec ?? 'Unknown'}${rate}` });
  }
  if (info.hasAudio) {
    const channels =
      info.channels === 1
        ? 'mono'
        : info.channels === 2
          ? 'stereo'
          : `${String(info.channels)} channels`;
    const rate = `${String(Math.round(info.sampleRate / 100) / 10)} kHz`;
    rows.push({ label: 'Audio', value: `${info.audioCodec ?? 'Unknown'}, ${rate} ${channels}` });
  }
  return rows;
}

function describeItem(project: Project, item: ProjectItem): InfoSection {
  if (item.kind === 'bin') {
    const count = Object.values(project.items).filter((other) => other.binId === item.id).length;
    return {
      title: item.name,
      rows: [
        { label: 'Type', value: 'Bin' },
        { label: 'Contains', value: `${String(count)} ${count === 1 ? 'item' : 'items'}` },
      ],
    };
  }
  if (item.kind === 'sequence') {
    return {
      title: item.name,
      rows: [
        { label: 'Type', value: 'Sequence' },
        { label: 'Size', value: `${String(item.width)} × ${String(item.height)}` },
        { label: 'Frame rate', value: `${frameRateLabel(item.rate)} fps` },
      ],
    };
  }
  if (item.kind !== 'media') {
    return { title: item.name, rows: [{ label: 'Type', value: 'Generated' }] };
  }
  const { info } = item;
  const type = info.still ? 'Still image' : info.hasVideo ? 'Video' : 'Audio';
  return {
    title: item.name,
    rows: [
      { label: 'Type', value: type },
      ...(info.hasVideo
        ? [{ label: 'Size', value: `${String(info.width)} × ${String(info.height)}` }]
        : []),
      ...(info.still ? [] : [{ label: 'Duration', value: formatClock(sourceDuration(item)) }]),
      ...codecs(info),
      { label: 'File size', value: formatBytes(info.size) },
      { label: 'Location', value: item.path },
    ],
  };
}

function describeClip(
  project: Project,
  sequence: Sequence,
  clipId: Id,
  linked = false,
): InfoSection | null {
  const found = findClip(sequence, clipId);
  if (!found) return null;
  const { clip, track } = found;
  const source = getSource(project, clip.sourceId);
  return {
    title: clip.name,
    rows: [
      {
        label: 'Type',
        value: linked
          ? 'Video and audio clip'
          : track.kind === 'video'
            ? 'Video clip'
            : 'Audio clip',
      },
      { label: 'Start', value: formatTimecode(clip.start, sequence.rate) },
      { label: 'End', value: formatTimecode(clip.start + clip.duration, sequence.rate) },
      { label: 'Duration', value: formatTimecode(clip.duration, sequence.rate) },
      ...(clip.speed !== 1
        ? [{ label: 'Speed', value: `${String(Math.round(clip.speed * 100))}%` }]
        : []),
      ...(track.kind === 'audio' && clip.gain !== 0
        ? [{ label: 'Gain', value: `${String(clip.gain)} dB` }]
        : []),
      ...(source ? [{ label: 'Source', value: source.name }] : []),
    ],
  };
}

/** The picture of a clip and the sound linked to it, which a click selects together. */
function linkedPicture(sequence: Sequence, clipIds: readonly Id[]): Id | null {
  const found = clipIds.map((id) => findClip(sequence, id));
  const linkId = found[0]?.clip.linkId;
  if (found.length !== 2 || !linkId) return null;
  if (!found.every((f) => f?.clip.linkId === linkId)) return null;
  return found.find((f) => f?.track.kind === 'video')?.clip.id ?? null;
}

/** The clips selected on the Timeline win over items selected in the Project panel. */
export function describeSelection(
  project: Project,
  sequence: Sequence | null,
  selectedClips: readonly Id[],
  selectedItems: readonly Id[],
): InfoSection | null {
  const picture = sequence && linkedPicture(sequence, selectedClips);
  if (sequence && picture) {
    const clip = describeClip(project, sequence, picture, true);
    if (clip) return clip;
  }
  if (sequence && selectedClips.length > 1)
    return { title: `${String(selectedClips.length)} clips selected`, rows: [] };
  const clipId = selectedClips[0];
  if (sequence && clipId) {
    const clip = describeClip(project, sequence, clipId);
    if (clip) return clip;
  }
  if (selectedItems.length > 1)
    return { title: `${String(selectedItems.length)} items selected`, rows: [] };
  const item = selectedItems[0] ? project.items[selectedItems[0]] : undefined;
  return item ? describeItem(project, item) : null;
}
