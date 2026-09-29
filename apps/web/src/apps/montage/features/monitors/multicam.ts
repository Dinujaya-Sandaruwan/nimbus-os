/**
 * The Program monitor's Multi-Camera view: every angle of the
 * multi-camera clip under the playhead, side by side in a grid, drawn by
 * rendering a sequence that holds one scaled copy of the clip per angle.
 */
import { createClip, createSequence, param } from '../../shared/model/create';
import { cameraCount } from '../../shared/model/cameras';
import { getSource, sequenceDuration } from '../../shared/model/lookup';
import type { Clip, Project, Sequence } from '../../shared/model/types';
import { pictureTime } from '../../shared/render/remap';
import { secondsToFrames } from '../../shared/time';

/** One angle's place in the grid, as fractions of the picture. */
export interface CameraCell {
  camera: number;
  /** The angle's track name, e.g. the file it came from. */
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CameraGrid {
  /** The angles laid out, to render at `gridFrame`. */
  sequence: Sequence;
  cells: CameraCell[];
  /** The angle the clip shows. */
  current: number;
}

/** Columns and rows for `count` angles: as square as it gets, wider than tall. */
export function gridShape(count: number): { columns: number; rows: number } {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)));
  return { columns, rows: Math.max(1, Math.ceil(count / columns)) };
}

/** The grid for multi-camera clip `clip`, or null if the clip doesn't play a multi-camera sequence. */
export function cameraGrid(project: Project, clip: Clip): CameraGrid | null {
  const item = getSource(project, clip.sourceId);
  const count = cameraCount(item);
  if (item?.kind !== 'sequence' || !count) return null;
  const { columns, rows } = gridShape(count);
  const grid = createSequence(
    'Multi-Camera',
    { width: item.width, height: item.height, rate: item.rate, sampleRate: item.sampleRate },
    null,
    { video: count, audio: 0 },
  );
  // Each cell keeps the picture's shape, the grid centred in whatever is spare.
  const fraction = Math.min(1 / columns, 1 / rows);
  const spareX = (1 - fraction * columns) / 2;
  const spareY = (1 - fraction * rows) / 2;
  const duration = Math.max(1, sequenceDuration(item));
  const cells: CameraCell[] = [];
  const videoTracks = grid.videoTracks.map((track, camera) => {
    const cell: CameraCell = {
      camera,
      name: item.videoTracks[camera]?.clips[0]?.name ?? `Camera ${String(camera + 1)}`,
      left: spareX + (camera % columns) * fraction,
      top: spareY + Math.floor(camera / columns) * fraction,
      width: fraction,
      height: fraction,
    };
    cells.push(cell);
    const angle = { ...createClip('video', item, grid, { start: 0, duration }), camera };
    const effects = angle.effects.map((effect) =>
      effect.type === 'motion'
        ? {
            ...effect,
            params: {
              ...effect.params,
              position: param([
                (cell.left + fraction / 2) * grid.width,
                (cell.top + fraction / 2) * grid.height,
              ]),
              scale: param(fraction * 100),
            },
          }
        : effect,
    );
    return { ...track, clips: [{ ...angle, effects }] };
  });
  return {
    sequence: { ...grid, videoTracks },
    cells,
    current: Math.min(count - 1, clip.camera ?? 0),
  };
}

/** The grid's frame showing what `clip` of `sequence` shows at frame `at`. */
export function gridFrame(grid: CameraGrid, sequence: Sequence, clip: Clip, at: number): number {
  return secondsToFrames(pictureTime(clip, sequence, at), grid.sequence.rate);
}
