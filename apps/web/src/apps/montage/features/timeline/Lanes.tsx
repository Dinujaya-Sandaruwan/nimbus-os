/**
 * The timeline lanes: each track's clips, the playhead, and while
 * dragging the snap line, marquee and how far the drag has gone. Project
 * items dropped here are placed where they land (Ctrl inserts).
 */
import { useState } from 'react';

import { applyToClip } from '../../shared/commands/effects';
import { carriesEffect, carriesItems, draggedEffect, draggedItems } from '../../shared/dnd';
import { putSequence } from '../../shared/edit/sequence';
import { clipEnd, getSource } from '../../shared/model/lookup';
import type { Id, Sequence } from '../../shared/model/types';
import { useMontage, useMontageStore, type SequenceView } from '../../shared/store/store';
import { targetedTracks } from '../../shared/store/targets';
import type { ToolId } from '../../shared/store/tools';
import { ClipView } from './ClipView';
import { dropItems, dropPatch } from './drop';
import { frameAtX, xOfFrame } from './geometry';
import { DIVIDER, rowAt, trackRows } from './rows';
import { SNAP_PIXELS, snapDelta, snapTargets } from './snap';
import styles from './Timeline.module.css';
import { useLaneGestures } from './useLaneGestures';

const CURSORS: Partial<Record<ToolId, string>> = {
  hand: 'grab',
  zoom: 'zoom-in',
  razor: 'crosshair',
  'track-select-forward': 'e-resize',
  'track-select-backward': 'w-resize',
};

interface Props {
  sequence: Sequence;
  view: SequenceView;
  width: number;
  offline: ReadonlySet<Id>;
  body: React.RefObject<HTMLDivElement | null>;
  onClipMenu: (event: React.MouseEvent, clipId: Id | null) => void;
}

export function Lanes({ sequence, view, width, offline, body, onClipMenu }: Props) {
  const store = useMontageStore();
  const project = useMontage((s) => s.project);
  const selected = useMontage((s) => s.selectedClips);
  const tool = useMontage((s) => s.tool);
  const layout = trackRows(sequence);
  const { overlay, handlers } = useLaneGestures({ sequence, view, layout, body });
  const [dropAt, setDropAt] = useState<number | null>(null);
  const shown = overlay.preview ?? sequence;
  const shownLayout = overlay.preview ? trackRows(overlay.preview) : layout;
  const targets = targetedTracks(view, sequence);
  const chosen = new Set(selected);

  /** The frame a drop at `x` lands on, snapped like a clip edge. */
  const dropFrame = (x: number) => {
    const frame = frameAtX(x, view);
    if (!store.getState().snapping) return frame;
    const targetFrames = snapTargets(sequence, view.playhead, new Set());
    return frame + snapDelta([frame], 0, targetFrames, SNAP_PIXELS / view.zoom).delta;
  };

  /** The clip under a drag, which a dragged effect goes on. */
  const clipUnder = (event: React.DragEvent) =>
    (event.target as HTMLElement).closest<HTMLElement>('[data-clip]')?.dataset.clip ?? null;

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    setDropAt(null);
    if (carriesEffect(event.dataTransfer)) {
      const id = clipUnder(event);
      const type = draggedEffect(event.dataTransfer);
      event.preventDefault();
      if (id && type) applyToClip(store, id, type);
      return;
    }
    if (!carriesItems(event.dataTransfer)) return;
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const state = store.getState();
    const items = draggedItems(event.dataTransfer)
      .map((id) => getSource(state.project, id))
      .filter((item) => item !== null);
    const row = layout.rows[rowAt(layout, event.clientY - box.top)];
    if (!row || !items.length) return;
    const list = row.track.kind === 'video' ? sequence.videoTracks : sequence.audioTracks;
    const patch = dropPatch(sequence, row.track.kind, list.indexOf(row.track));
    const mode = event.ctrlKey ? 'insert' : 'overwrite';
    const frame = dropFrame(event.clientX - box.left);
    const result = dropItems(state.project, sequence, items, frame, patch, mode);
    if (!result.ids.length) return;
    state.commit(
      mode === 'insert' ? 'Insert' : 'Overwrite',
      putSequence(state.project, result.sequence),
    );
    state.set({ selectedClips: result.ids });
  };

  const cursor = CURSORS[tool];

  return (
    <div
      className={styles.lanes}
      style={{ height: shownLayout.height, cursor }}
      data-drop={dropAt !== null || undefined}
      {...handlers}
      onDoubleClick={(event) => {
        const id = (event.target as HTMLElement).closest<HTMLElement>('[data-clip]')?.dataset.clip;
        const clip = id
          ? shown.videoTracks
              .concat(shown.audioTracks)
              .flatMap((t) => t.clips)
              .find((c) => c.id === id)
          : null;
        // Double-clicking a clip opens what it plays in the Source monitor.
        if (clip) store.getState().set({ source: { itemId: clip.sourceId, time: clip.sourceIn } });
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        const id = (event.target as HTMLElement).closest<HTMLElement>('[data-clip]')?.dataset.clip;
        onClipMenu(event, id ?? null);
      }}
      onDragOver={(event) => {
        if (carriesEffect(event.dataTransfer)) {
          if (!clipUnder(event)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          return;
        }
        if (!carriesItems(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setDropAt(dropFrame(event.clientX - event.currentTarget.getBoundingClientRect().left));
      }}
      onDragLeave={() => {
        setDropAt(null);
      }}
      onDrop={onDrop}
    >
      {shownLayout.rows.map(({ track, top }) => (
        <div
          key={track.id}
          className={styles.lane}
          data-targeted={targets.has(track.id) || undefined}
          style={{ top, height: track.height }}
        />
      ))}
      <div className={styles.divider} style={{ top: shownLayout.divider, height: DIVIDER }} />
      {shownLayout.rows.flatMap(({ track, top }) =>
        track.clips.map((clip) => {
          const left = xOfFrame(clip.start, view);
          const right = xOfFrame(clipEnd(clip), view);
          if (right < 0 || left > width) return null;
          const item = getSource(project, clip.sourceId);
          return (
            <ClipView
              key={clip.id}
              clip={clip}
              kind={track.kind}
              sequence={shown}
              item={item}
              offline={offline.has(clip.sourceId)}
              selected={chosen.has(clip.id)}
              left={left}
              top={top + 1}
              width={right - left}
              height={track.height - 2}
              laneWidth={width}
            />
          );
        }),
      )}
      <div className={styles.playhead} style={{ left: xOfFrame(view.playhead, view) }} />
      {overlay.snapAt !== null && (
        <div className={styles.snapLine} style={{ left: xOfFrame(overlay.snapAt, view) }} />
      )}
      {dropAt !== null && (
        <div className={styles.snapLine} style={{ left: xOfFrame(dropAt, view) }} />
      )}
      {overlay.marquee && (
        <div
          className={styles.marquee}
          style={{
            left: overlay.marquee.x,
            top: overlay.marquee.y,
            width: overlay.marquee.width,
            height: overlay.marquee.height,
          }}
        />
      )}
      {overlay.readout && (
        <div className={styles.readout} style={{ left: overlay.readout.x, top: overlay.readout.y }}>
          {overlay.readout.text}
        </div>
      )}
    </div>
  );
}
