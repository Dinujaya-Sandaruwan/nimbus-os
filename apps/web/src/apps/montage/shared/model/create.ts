/** Factories for new project items, tracks, clips and their built-in effects. */
import { type FrameRate } from '../time';
import { DEFAULT_LABELS } from './labels';
import type {
  Bin,
  Caption,
  CaptionStyle,
  CaptionTrack,
  Clip,
  Effect,
  GeneratedItem,
  GeneratorKind,
  Id,
  MediaInfo,
  MediaItem,
  Param,
  ParamValue,
  Project,
  ProjectSettings,
  Sequence,
  SourceItem,
  Track,
  TrackKind,
} from './types';

/** A random id that stays unique across sessions, since projects are saved. */
export function newId(): Id {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

export const DEFAULT_PROJECT_SETTINGS: ProjectSettings = {
  stillDuration: 5,
  videoTransitionDuration: 1,
  audioTransitionDuration: 1,
};

export function createProject(settings: ProjectSettings = DEFAULT_PROJECT_SETTINGS): Project {
  return { version: 1, items: {}, settings: { ...settings } };
}

export function createBin(name: string, binId: Id | null = null): Bin {
  return { kind: 'bin', id: newId(), name, binId, label: DEFAULT_LABELS.bin };
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** The picture a generated item makes, how long it runs when placed, and its colour. */
export interface GeneratedSpec {
  width: number;
  height: number;
  rate: FrameRate;
  duration: number;
  color: string;
}

export function createGenerated(
  generator: GeneratorKind,
  name: string,
  spec: GeneratedSpec,
  binId: Id | null = null,
): GeneratedItem {
  return {
    kind: 'generated',
    id: newId(),
    name,
    binId,
    label: DEFAULT_LABELS.generated,
    generator,
    ...spec,
    rate: { ...spec.rate },
  };
}

export function mediaLabel(info: MediaInfo): MediaItem['label'] {
  if (info.still) return DEFAULT_LABELS.still;
  if (info.hasVideo && info.hasAudio) return DEFAULT_LABELS.movie;
  return info.hasVideo ? DEFAULT_LABELS.video : DEFAULT_LABELS.audio;
}

export function createMediaItem(path: string, info: MediaInfo, binId: Id | null = null): MediaItem {
  return {
    kind: 'media',
    id: newId(),
    name: baseName(path),
    binId,
    label: mediaLabel(info),
    path,
    info,
    range: null,
    inPoint: null,
    outPoint: null,
    markers: [],
  };
}

export interface SequenceSettings {
  width: number;
  height: number;
  rate: FrameRate;
  sampleRate: number;
}

export const DEFAULT_SEQUENCE: SequenceSettings = {
  width: 1920,
  height: 1080,
  rate: { num: 30, den: 1 },
  sampleRate: 48000,
};

export function createTrack(kind: TrackKind, number: number): Track {
  return {
    id: newId(),
    kind,
    name: `${kind === 'video' ? 'Video' : 'Audio'} ${String(number)}`,
    clips: [],
    locked: false,
    syncLock: true,
    output: true,
    solo: false,
    height: kind === 'video' ? 48 : 40,
    volume: 0,
    pan: 0,
  };
}

export function createSequence(
  name: string,
  settings: SequenceSettings = DEFAULT_SEQUENCE,
  binId: Id | null = null,
  tracks = { video: 3, audio: 3 },
): Sequence {
  return {
    kind: 'sequence',
    id: newId(),
    name,
    binId,
    label: DEFAULT_LABELS.sequence,
    ...settings,
    videoTracks: Array.from({ length: tracks.video }, (_, i) => createTrack('video', i + 1)),
    audioTracks: Array.from({ length: tracks.audio }, (_, i) => createTrack('audio', i + 1)),
    masterVolume: 0,
    masterEffects: [],
    inPoint: null,
    outPoint: null,
    markers: [],
    captionTracks: [],
  };
}

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  font: '"Inter Variable", Inter, system-ui, sans-serif',
  weight: '500',
  italic: false,
  size: 54,
  color: [1, 1, 1],
  align: 'center',
  background: true,
  backgroundColor: [0, 0, 0],
  backgroundOpacity: 60,
  placement: 'bottom',
  margin: 8,
};

export function createCaptionTrack(number: number): CaptionTrack {
  return {
    id: newId(),
    name: `Subtitle ${String(number)}`,
    captions: [],
    shown: true,
    locked: false,
    style: DEFAULT_CAPTION_STYLE,
  };
}

export function createCaption(start: number, duration: number, text: string): Caption {
  return { id: newId(), start, duration, text };
}

export function param(value: ParamValue): Param {
  return { value, keyframes: null };
}

export function createEffect(
  type: string,
  params: Record<string, ParamValue>,
  intrinsic = false,
): Effect {
  const entries = Object.entries(params).map(([key, value]) => [key, param(value)] as const);
  return {
    id: newId(),
    type,
    enabled: true,
    intrinsic,
    params: Object.fromEntries(entries),
    masks: [],
  };
}

/** The pixel size a source item shows at, after its rotation. */
export function sourceSize(item: SourceItem): { width: number; height: number } {
  if (item.kind !== 'media') return { width: item.width, height: item.height };
  const { width, height, rotation } = item.info;
  return rotation === 90 || rotation === 270 ? { width: height, height: width } : { width, height };
}

/**
 * Motion, Opacity and Time Remapping, which every video clip has. Position
 * is in sequence pixels and the anchor point in the source's own pixels,
 * both centred.
 */
export function videoIntrinsics(sequence: Sequence, item: SourceItem): Effect[] {
  const size = sourceSize(item);
  return [
    createEffect(
      'motion',
      {
        position: [sequence.width / 2, sequence.height / 2],
        scale: 100,
        scaleWidth: 100,
        uniformScale: true,
        rotation: 0,
        anchor: [size.width / 2, size.height / 2],
        antiFlicker: 0,
      },
      true,
    ),
    createEffect('opacity', { opacity: 100, blendMode: 'normal' }, true),
    createEffect('time-remap', { speed: 100 }, true),
  ];
}

/** Volume, Channel Volume and Panner, which every audio clip has. */
export function audioIntrinsics(): Effect[] {
  return [
    createEffect('volume', { bypass: false, level: 0 }, true),
    createEffect('channel-volume', { left: 0, right: 0 }, true),
    createEffect('panner', { balance: 0 }, true),
  ];
}

export interface ClipPlacement {
  start: number;
  duration: number;
  sourceIn?: number;
  linkId?: Id | null;
}

export function createClip(
  kind: TrackKind,
  item: SourceItem,
  sequence: Sequence,
  placement: ClipPlacement,
): Clip {
  return {
    id: newId(),
    name: item.name,
    sourceId: item.id,
    start: placement.start,
    duration: placement.duration,
    sourceIn: placement.sourceIn ?? 0,
    speed: 1,
    reversed: false,
    enabled: true,
    linkId: placement.linkId ?? null,
    groupId: null,
    label: item.label,
    gain: 0,
    soundType: null,
    effects: kind === 'video' ? videoIntrinsics(sequence, item) : audioIntrinsics(),
    markers: [],
    transitionIn: null,
    transitionOut: null,
  };
}
