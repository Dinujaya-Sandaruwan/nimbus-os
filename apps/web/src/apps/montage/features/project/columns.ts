/**
 * The Project panel's list view columns, what each shows for an item, and
 * sorting and searching the items in a bin.
 */
import { formatBytes } from '@/lib/format';

import { isInside, itemsIn, sequenceDuration } from '../../shared/model/lookup';
import type { Id, Project, ProjectItem } from '../../shared/model/types';
import {
  formatTimecode,
  frameRateLabel,
  framesToSeconds,
  secondsToFrames,
  type FrameRate,
} from '../../shared/time';

export type ColumnId =
  | 'name'
  | 'frameRate'
  | 'mediaStart'
  | 'mediaEnd'
  | 'mediaDuration'
  | 'inPoint'
  | 'outPoint'
  | 'videoInfo'
  | 'audioInfo'
  | 'type'
  | 'size'
  | 'path';

export interface Column {
  id: ColumnId;
  label: string;
  width: number;
  /** Numbers right-align and sort as numbers. */
  numeric?: boolean;
}

export const COLUMNS: Column[] = [
  { id: 'name', label: 'Name', width: 220 },
  { id: 'frameRate', label: 'Frame Rate', width: 84, numeric: true },
  { id: 'mediaStart', label: 'Media Start', width: 96, numeric: true },
  { id: 'mediaEnd', label: 'Media End', width: 96, numeric: true },
  { id: 'mediaDuration', label: 'Media Duration', width: 108, numeric: true },
  { id: 'inPoint', label: 'Video In Point', width: 104, numeric: true },
  { id: 'outPoint', label: 'Video Out Point', width: 110, numeric: true },
  { id: 'videoInfo', label: 'Video Info', width: 140 },
  { id: 'audioInfo', label: 'Audio Info', width: 150 },
  { id: 'type', label: 'Type', width: 90 },
  { id: 'size', label: 'Size', width: 80, numeric: true },
  { id: 'path', label: 'File Path', width: 260 },
];

/** Counted in timecode at this rate when the media has none of its own. */
const FALLBACK_RATE: FrameRate = { num: 30, den: 1 };

/** The rate an item's timecode counts in, or null for bins. */
export function itemRate(item: ProjectItem): FrameRate | null {
  switch (item.kind) {
    case 'bin':
      return null;
    case 'media':
      return item.info.rate ?? FALLBACK_RATE;
    default:
      return item.rate;
  }
}

/** Where the item's media starts and how long it runs, in seconds. */
function span(project: Project, item: ProjectItem): { start: number; duration: number } | null {
  switch (item.kind) {
    case 'bin':
      return null;
    case 'media':
      if (item.info.still) return { start: 0, duration: project.settings.stillDuration };
      return item.range
        ? { start: item.range.start, duration: item.range.end - item.range.start }
        : { start: 0, duration: item.info.duration };
    case 'generated':
      return { start: 0, duration: item.duration };
    case 'sequence':
      return { start: 0, duration: framesToSeconds(sequenceDuration(item), item.rate) };
  }
}

export function typeName(item: ProjectItem): string {
  switch (item.kind) {
    case 'bin':
      return 'Bin';
    case 'sequence':
      return 'Sequence';
    case 'generated':
      return 'Synthetic';
    case 'media':
      if (item.range) return 'Subclip';
      if (item.info.still) return 'Still Image';
      if (!item.info.hasVideo) return 'Audio';
      return item.info.hasAudio ? 'Movie' : 'Video';
  }
}

function channelName(channels: number): string {
  if (channels === 1) return 'Mono';
  if (channels === 2) return 'Stereo';
  if (channels === 6) return '5.1';
  return `${String(channels)} Channels`;
}

/** "1920 x 1080 (1.0)", the picture size and pixel aspect ratio. */
function videoInfo(item: ProjectItem): string {
  if (item.kind === 'bin') return '';
  if (item.kind === 'media') {
    if (!item.info.hasVideo) return '';
    const turned = item.info.rotation === 90 || item.info.rotation === 270;
    const w = turned ? item.info.height : item.info.width;
    const h = turned ? item.info.width : item.info.height;
    return `${String(w)} x ${String(h)} (1.0)`;
  }
  return `${String(item.width)} x ${String(item.height)} (1.0)`;
}

function audioInfo(item: ProjectItem): string {
  if (item.kind === 'sequence') return `${String(item.sampleRate)} Hz - Stereo`;
  if (item.kind !== 'media' || !item.info.hasAudio) return '';
  return `${String(item.info.sampleRate)} Hz - ${channelName(item.info.channels)}`;
}

function markPoint(item: ProjectItem, which: 'inPoint' | 'outPoint'): number | null {
  if (item.kind === 'media' || item.kind === 'sequence') {
    const point = item[which];
    if (point === null) return null;
    // Sequences keep marks in frames; media keeps them in seconds.
    return item.kind === 'sequence' ? framesToSeconds(point, item.rate) : point;
  }
  return null;
}

/** What a column sorts by: a number for timing columns, text otherwise. */
export function sortValue(project: Project, item: ProjectItem, column: ColumnId): string | number {
  const range = span(project, item);
  switch (column) {
    case 'name':
      return item.name;
    case 'frameRate': {
      const rate = item.kind === 'media' ? item.info.rate : itemRate(item);
      return rate ? rate.num / rate.den : -1;
    }
    case 'mediaStart':
      return range?.start ?? -1;
    case 'mediaEnd':
      return range ? range.start + range.duration : -1;
    case 'mediaDuration':
      return range?.duration ?? -1;
    case 'inPoint':
      return markPoint(item, 'inPoint') ?? -1;
    case 'outPoint':
      return markPoint(item, 'outPoint') ?? -1;
    case 'videoInfo':
      return videoInfo(item);
    case 'audioInfo':
      return audioInfo(item);
    case 'type':
      return typeName(item);
    case 'size':
      return item.kind === 'media' ? item.info.size : -1;
    case 'path':
      return item.kind === 'media' ? item.path : '';
  }
}

/** A column's text for an item. */
export function cellText(project: Project, item: ProjectItem, column: ColumnId): string {
  const rate = itemRate(item);
  const range = span(project, item);
  const timecode = (seconds: number) =>
    rate ? formatTimecode(secondsToFrames(seconds, rate), rate) : '';
  switch (column) {
    case 'frameRate': {
      const own = item.kind === 'media' ? item.info.rate : rate;
      return own ? `${frameRateLabel(own)} fps` : '';
    }
    case 'mediaStart':
      return range ? timecode(range.start) : '';
    case 'mediaEnd':
      // The last frame, as Premiere shows it, not the moment after it.
      return range && rate
        ? formatTimecode(Math.max(0, secondsToFrames(range.start + range.duration, rate) - 1), rate)
        : '';
    case 'mediaDuration':
      return range && rate ? formatTimecode(secondsToFrames(range.duration, rate), rate) : '';
    case 'inPoint':
    case 'outPoint': {
      const point = markPoint(item, column);
      return point === null ? '' : timecode(point);
    }
    case 'size':
      return item.kind === 'media' ? formatBytes(item.info.size) : '';
    default:
      return String(sortValue(project, item, column));
  }
}

export interface SortOrder {
  column: ColumnId;
  descending: boolean;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function sortItems(project: Project, items: ProjectItem[], order: SortOrder): ProjectItem[] {
  const sign = order.descending ? -1 : 1;
  const compare = (a: ProjectItem, b: ProjectItem) => {
    const x = sortValue(project, a, order.column);
    const y = sortValue(project, b, order.column);
    const byColumn =
      typeof x === 'number' && typeof y === 'number'
        ? x - y
        : collator.compare(String(x), String(y));
    return byColumn * sign || collator.compare(a.name, b.name);
  };
  return items.slice().sort(compare);
}

/**
 * The items the panel lists for a bin: its own items, or while searching,
 * every item inside it at any depth whose name or file matches.
 */
export function visibleItems(project: Project, binId: Id | null, query: string): ProjectItem[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return itemsIn(project, binId);
  return Object.values(project.items).filter((item) => {
    if (binId && (item.id === binId || !isInside(project, item.id, binId))) return false;
    const text = item.kind === 'media' ? `${item.name}\n${item.path}` : item.name;
    return text.toLocaleLowerCase().includes(needle);
  });
}
