/**
 * The Montage project: everything saved in a `.montage` file. Projects are
 * immutable values; every edit makes a new one that shares whatever it
 * didn't touch, which is what undo keeps.
 *
 * Units: sequence positions and durations are whole frames at the
 * sequence's frame rate; positions inside media are seconds.
 */
import type { FrameRate } from '../time';
import type { LabelColor } from './labels';

export type Id = string;

/** Fields every item in the Project panel has. */
interface ItemBase {
  id: Id;
  name: string;
  /** The bin holding it; null for the top level of the project. */
  binId: Id | null;
  label: LabelColor;
}

export interface Bin extends ItemBase {
  kind: 'bin';
}

/** What probing a media file found out. */
export interface MediaInfo {
  /** Seconds; 0 for still images. */
  duration: number;
  still: boolean;
  hasVideo: boolean;
  hasAudio: boolean;
  width: number;
  height: number;
  /** Clockwise degrees the picture is meant to be shown turned. */
  rotation: 0 | 90 | 180 | 270;
  rate: FrameRate | null;
  videoCodec: string | null;
  audioCodec: string | null;
  channels: number;
  sampleRate: number;
  /** File size in bytes. */
  size: number;
}

/**
 * A marker. Its `time` and `duration` are frames on a sequence and
 * seconds on media.
 */
export interface Marker {
  id: Id;
  time: number;
  duration: number;
  name: string;
  comment: string;
  color: MarkerColor;
  type: 'comment' | 'chapter' | 'segmentation' | 'web-link';
}

export type MarkerColor =
  'green' | 'red' | 'purple' | 'orange' | 'yellow' | 'white' | 'blue' | 'cyan';

/** A video, audio or image file, or a subclip of one. */
export interface MediaItem extends ItemBase {
  kind: 'media';
  /** Where the file lives in the Linux filesystem. */
  path: string;
  info: MediaInfo;
  /** For a subclip, the part of the file it covers, in seconds. */
  range: { start: number; end: number } | null;
  /** In and out marks set in the Source monitor, in seconds. */
  inPoint: number | null;
  outPoint: number | null;
  markers: Marker[];
  /**
   * A small copy of the file the monitors can play instead, made by
   * Create Proxies; export always reads the file itself.
   */
  proxy?: string;
}

export type GeneratorKind =
  | 'color-matte'
  | 'bars-and-tone'
  | 'black-video'
  | 'transparent-video'
  | 'adjustment-layer'
  | 'counting-leader'
  /** Text and shapes, drawn by its clip's graphic layers over transparency. */
  | 'graphic';

/** An item Montage makes itself (File › New): mattes, bars, leaders. */
export interface GeneratedItem extends ItemBase {
  kind: 'generated';
  generator: GeneratorKind;
  width: number;
  height: number;
  rate: FrameRate;
  /** The default length when placed, in seconds. */
  duration: number;
  /** CSS colour, for colour mattes. */
  color: string;
}

export type ParamValue = number | boolean | string | readonly number[];

export type Interpolation = 'linear' | 'bezier' | 'hold';

export interface Keyframe {
  /** Seconds of the clip's source time, so keyframes stay with the pictures. */
  time: number;
  value: ParamValue;
  interpolation: Interpolation;
  /** Bezier handles as influence (0–1) on each side; ease in/out sets them. */
  easeIn: number;
  easeOut: number;
}

/** An effect setting; animated once it has keyframes. */
export interface Param {
  value: ParamValue;
  keyframes: Keyframe[] | null;
}

export interface Mask {
  id: Id;
  name: string;
  shape: 'ellipse' | 'rectangle' | 'path';
  /** Closed path as flat [x, y, …] in the clip's own pixels; rectangles and ellipses fill the bounds of theirs. */
  path: Param;
  feather: Param;
  opacity: Param;
  expansion: Param;
  inverted: boolean;
}

export interface Effect {
  id: Id;
  /** The effect's kind, e.g. `motion` or `gaussian-blur`. */
  type: string;
  enabled: boolean;
  /** Motion, Opacity, Volume and the like, which every clip has and can't be removed. */
  intrinsic: boolean;
  params: Record<string, Param>;
  masks: Mask[];
}

/**
 * A transition at one end of a clip. Where another clip ends right where
 * this one starts, the transition at its start mixes the two; otherwise it
 * fades the clip in (or out) on its own.
 */
export interface Transition {
  id: Id;
  /** The transition's kind, e.g. `cross-dissolve`. */
  type: string;
  /** Length in sequence frames. */
  duration: number;
  /**
   * How many of its frames come before the cut: 0 starts at the cut, half
   * its length centres on it, all of it ends at it.
   */
  offset: number;
  /** Plays it backwards, e.g. an iris closing instead of opening. */
  reversed: boolean;
  params: Record<string, ParamValue>;
}

/** Essential Sound's kinds of audio. */
export type SoundType = 'dialogue' | 'music' | 'sfx' | 'ambience';

export interface Clip {
  id: Id;
  name: string;
  /** The media, sequence (nested) or generated item it plays. */
  sourceId: Id;
  /** First frame on the sequence. */
  start: number;
  /** Length in sequence frames. */
  duration: number;
  /** Seconds into the source at the clip's first frame. */
  sourceIn: number;
  /** Playback speed; 1 is normal, 2 twice as fast. */
  speed: number;
  reversed: boolean;
  enabled: boolean;
  /** Clips sharing a link id (a video and its audio) move and trim together. */
  linkId: Id | null;
  groupId: Id | null;
  label: LabelColor;
  /** Audio clip gain in dB, applied before effects. */
  gain: number;
  /** What Essential Sound treats the audio as; null until it's tagged. */
  soundType: SoundType | null;
  effects: Effect[];
  markers: Marker[];
  /** The transition at its first frame, into it from the clip before. */
  transitionIn: Transition | null;
  /** A transition out of it at its last frame, used when no clip follows with one of its own. */
  transitionOut: Transition | null;
  /**
   * The camera it shows, when it plays a multi-camera source sequence:
   * the index of that sequence's video track. Camera 1 when unset.
   */
  camera?: number;
}

export type TrackKind = 'video' | 'audio';

export interface Track {
  id: Id;
  kind: TrackKind;
  name: string;
  /** Sorted by start and never overlapping. */
  clips: Clip[];
  locked: boolean;
  syncLock: boolean;
  /** Video tracks: shown in the output. Audio tracks: not muted. */
  output: boolean;
  solo: boolean;
  /** Row height in the timeline, in pixels. */
  height: number;
  /** Track fader in dB. */
  volume: number;
  /** -1 (left) to 1 (right). */
  pan: number;
}

/** Words shown over the picture for a while, on a caption track. */
export interface Caption {
  id: Id;
  /** Sequence frames. */
  start: number;
  duration: number;
  text: string;
}

/** How a caption track's words look, as Premiere's track style sets them. */
export interface CaptionStyle {
  /** A CSS font stack, from the graphics fonts. */
  font: string;
  weight: string;
  italic: boolean;
  /** Font size in pixels on a picture 1080 tall; other sizes scale it. */
  size: number;
  color: readonly number[];
  align: 'left' | 'center' | 'right';
  background: boolean;
  backgroundColor: readonly number[];
  backgroundOpacity: number;
  placement: 'top' | 'bottom';
  /** Space between the words and the picture's edge, as a percentage of its height. */
  margin: number;
}

/** Captions for a sequence, drawn over its picture while the track is shown. */
export interface CaptionTrack {
  id: Id;
  name: string;
  /** In time order, never overlapping. */
  captions: Caption[];
  /** Only one caption track shows at a time, as in Premiere. */
  shown: boolean;
  locked: boolean;
  style: CaptionStyle;
}

export interface Sequence extends ItemBase {
  kind: 'sequence';
  width: number;
  height: number;
  rate: FrameRate;
  sampleRate: number;
  /** Bottom first: V1 is `videoTracks[0]`. */
  videoTracks: Track[];
  /** Top first: A1 is `audioTracks[0]`. */
  audioTracks: Track[];
  /** Master fader in dB. */
  masterVolume: number;
  masterEffects: Effect[];
  inPoint: number | null;
  outPoint: number | null;
  markers: Marker[];
  /** Top first, drawn above the video tracks. */
  captionTracks: CaptionTrack[];
  /**
   * A multi-camera source sequence: each video track is a camera angle,
   * and a clip playing it shows only the angle it's cut to.
   */
  multiCamera?: boolean;
}

export type ProjectItem = Bin | MediaItem | GeneratedItem | Sequence;

/** Items a clip can play. */
export type SourceItem = MediaItem | GeneratedItem | Sequence;

export interface ProjectSettings {
  /** How long stills and generated items are when placed, in seconds. */
  stillDuration: number;
  /** Default transition length, in seconds. */
  videoTransitionDuration: number;
  audioTransitionDuration: number;
}

export interface Project {
  version: 1;
  items: Record<Id, ProjectItem>;
  settings: ProjectSettings;
}
