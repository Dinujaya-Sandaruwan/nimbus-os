/**
 * Copy and paste of timeline clips, and Paste Attributes. The clipboard
 * keeps clips relative to the earliest one and to the lowest video and
 * top audio track copied from, so a paste lands in the same shape.
 */
import { audioIntrinsics, newId, videoIntrinsics } from '../model/create';
import { allClips, getSource } from '../model/lookup';
import type { Clip, Effect, Id, Project, Sequence, TrackKind } from '../model/types';
import { placeClips, type PlaceMode } from './place';
import { idRemapper, updateClips } from './sequence';

export interface CopiedClip {
  kind: TrackKind;
  /** Tracks above the lowest copied video track, or below the top copied audio track. */
  track: number;
  clip: Clip;
}

export interface ClipBoard {
  clips: CopiedClip[];
}

/** Copies the clips, or returns null when none of them exist. */
export function copyClips(sequence: Sequence, ids: readonly Id[]): ClipBoard | null {
  const wanted = new Set(ids);
  const refs = allClips(sequence).filter((ref) => wanted.has(ref.clip.id));
  if (!refs.length) return null;
  const from = Math.min(...refs.map((ref) => ref.clip.start));
  const indexOf = (kind: TrackKind, trackId: Id) =>
    (kind === 'video' ? sequence.videoTracks : sequence.audioTracks).findIndex(
      (t) => t.id === trackId,
    );
  const lowest = (kind: TrackKind) =>
    Math.min(...refs.filter((r) => r.track.kind === kind).map((r) => indexOf(kind, r.track.id)));
  const base = { video: lowest('video'), audio: lowest('audio') };
  return {
    clips: refs.map(({ track, clip }) => ({
      kind: track.kind,
      track: indexOf(track.kind, track.id) - base[track.kind],
      clip: { ...clip, start: clip.start - from },
    })),
  };
}

/** The tracks a paste starts from: the lowest targeted video and top targeted audio. */
export interface PasteTargets {
  video: Id | null;
  audio: Id | null;
}

/**
 * Paste (overwrite) and Paste Insert at `at`. Clips whose track doesn't
 * exist are left out; each paste gets new ids and new links.
 */
export function pasteClips(
  sequence: Sequence,
  board: ClipBoard,
  at: number,
  targets: PasteTargets,
  mode: PlaceMode,
): { sequence: Sequence; ids: Id[]; end: number } {
  const links = idRemapper();
  const groups = idRemapper();
  const start = (kind: TrackKind) => {
    const list = kind === 'video' ? sequence.videoTracks : sequence.audioTracks;
    const index = list.findIndex((t) => t.id === targets[kind]);
    return { list, index };
  };
  const placements = board.clips.flatMap(({ kind, track, clip }) => {
    const { list, index } = start(kind);
    const target = index < 0 ? undefined : list[index + track];
    if (!target || target.locked) return [];
    return [
      {
        trackId: target.id,
        clip: {
          ...clip,
          id: newId(),
          start: clip.start + at,
          linkId: links(clip.linkId),
          groupId: groups(clip.groupId),
          effects: clip.effects.map((e) => ({ ...e, id: newId() })),
        },
      },
    ];
  });
  const end = Math.max(at, ...placements.map((p) => p.clip.start + p.clip.duration));
  return {
    sequence: placeClips(sequence, placements, mode),
    ids: placements.map((p) => p.clip.id),
    end,
  };
}

/** What Paste Attributes carries over. */
export interface AttributeChoice {
  /** Motion, Opacity, Volume and the other built-in effects. */
  intrinsics: boolean;
  /** Added effects, appended after the clip's own. */
  effects: boolean;
  speed: boolean;
}

const copyEffect = (effect: Effect): Effect => ({ ...effect, id: newId() });

/** Paste Attributes: gives the clips `from`'s settings, per `choice`. */
export function pasteAttributes(
  sequence: Sequence,
  from: Clip,
  ids: readonly Id[],
  choice: AttributeChoice,
): Sequence {
  const intrinsic = from.effects.filter((e) => e.intrinsic);
  const added = from.effects.filter((e) => !e.intrinsic);
  const types = new Set(from.effects.map((e) => e.type));
  return updateClips(sequence, ids, (clip) => {
    if (clip.id === from.id) return clip;
    // Video settings only suit video clips, audio settings audio clips.
    if (!clip.effects.some((e) => e.intrinsic && types.has(e.type))) return clip;
    let effects = clip.effects;
    if (choice.intrinsics)
      effects = effects.map((e) => {
        const match = intrinsic.find((i) => i.type === e.type);
        return match ? { ...copyEffect(match), id: e.id } : e;
      });
    if (choice.effects) effects = [...effects, ...added.map(copyEffect)];
    return choice.speed
      ? { ...clip, effects, speed: from.speed, reversed: from.reversed }
      : { ...clip, effects };
  });
}

/** Remove Attributes: back to default built-in settings, without added effects. */
export function removeAttributes(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
): Sequence {
  return updateClips(sequence, ids, (clip) => {
    const item = getSource(project, clip.sourceId);
    if (!item) return clip;
    const video = clip.effects.some((e) => e.type === 'motion');
    const effects = video ? videoIntrinsics(sequence, item) : audioIntrinsics();
    return { ...clip, effects };
  });
}
