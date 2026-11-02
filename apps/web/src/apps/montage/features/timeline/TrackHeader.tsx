/**
 * A track's header: the Source patch and the edit target, lock, sync lock,
 * the eye (video) or mute, solo and Voice-over Record (audio), its name, and a bottom edge
 * that drags to resize the row.
 */
import { Eye, EyeOff, Lock, LockOpen, Link2, Link2Off } from 'lucide-react';
import { useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { putSequence } from '../../shared/edit/sequence';
import { setTrack, type TrackSettings } from '../../shared/edit/tracks';
import { trackLabel } from '../../shared/model/lookup';
import type { Sequence, Track } from '../../shared/model/types';
import { useMontageStore, type SequenceView } from '../../shared/store/store';
import { sourcePatchOf, targetedTracks, toggleTarget } from '../../shared/store/targets';
import { addTrack, deleteEmptyTracks, deleteTrack } from './actions';
import { MAX_TRACK_HEIGHT, MIN_TRACK_HEIGHT } from './rows';
import styles from './Timeline.module.css';
import { VoiceOverButton } from './VoiceOverButton';

interface Props {
  sequence: Sequence;
  view: SequenceView;
  track: Track;
  top: number;
}

export function TrackHeader({ sequence, view, track, top }: Props) {
  const store = useMontageStore();
  const [renaming, setRenaming] = useState(false);
  const label = trackLabel(sequence, track);
  const video = track.kind === 'video';
  const patch = sourcePatchOf(view, sequence);
  const patched = patch[track.kind] === track.id;
  const targeted = targetedTracks(view, sequence).has(track.id);

  const change = (name: string, settings: TrackSettings, amend = false) => {
    const state = store.getState();
    const next = setTrack(sequence, track.id, settings);
    state.commit(name, putSequence(state.project, next), { amend });
  };

  const index = (video ? sequence.videoTracks : sequence.audioTracks).indexOf(track);
  const kindName = video ? 'Video' : 'Audio';
  const menu = (event: React.MouseEvent) => {
    event.preventDefault();
    openContextMenu(event, [
      {
        label: 'Rename',
        onSelect: () => {
          setRenaming(true);
        },
      },
      { type: 'separator' },
      {
        label: `Add ${kindName} Track Above`,
        onSelect: () => {
          addTrack(store, track.kind, index + (video ? 1 : 0));
        },
      },
      {
        label: `Add ${kindName} Track Below`,
        onSelect: () => {
          addTrack(store, track.kind, index + (video ? 0 : 1));
        },
      },
      {
        label: 'Delete Track',
        onSelect: () => {
          deleteTrack(store, track.id);
        },
      },
      {
        label: 'Delete Empty Tracks',
        onSelect: () => {
          deleteEmptyTracks(store);
        },
      },
    ]);
  };

  const resize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const startHeight = track.height;
    const move = (e: PointerEvent) => {
      const height = Math.round(
        Math.min(MAX_TRACK_HEIGHT, Math.max(MIN_TRACK_HEIGHT, startHeight + e.clientY - startY)),
      );
      // Only the latest height matters, so one History step covers the drag.
      change('Track Height', { height }, true);
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
  };

  return (
    <div
      className={styles.header}
      style={{ top, height: track.height }}
      data-locked={track.locked || undefined}
      onContextMenu={menu}
    >
      <button
        type="button"
        className={styles.chip}
        aria-pressed={patched}
        title={`Source patching: ${patched ? 'on' : 'off'}`}
        onClick={() => {
          store.getState().updateView(sequence.id, {
            patch: { ...patch, [track.kind]: patched ? null : track.id },
          });
        }}
      >
        {video ? 'V' : 'A'}
      </button>
      <button
        type="button"
        className={styles.toggle}
        aria-pressed={track.locked}
        aria-label="Toggle Track Lock"
        title="Toggle Track Lock"
        onClick={() => {
          change(track.locked ? 'Unlock Track' : 'Lock Track', { locked: !track.locked });
        }}
      >
        {track.locked ? <Lock size={12} /> : <LockOpen size={12} />}
      </button>
      <button
        type="button"
        className={styles.chip}
        aria-pressed={targeted}
        title="Target track for edits at the playhead"
        onClick={() => {
          store
            .getState()
            .updateView(sequence.id, { targets: toggleTarget(view, sequence, track.id) });
        }}
      >
        {label}
      </button>
      <button
        type="button"
        className={styles.toggle}
        aria-pressed={track.syncLock}
        aria-label="Toggle Sync Lock"
        title="Toggle Sync Lock"
        onClick={() => {
          change('Sync Lock', { syncLock: !track.syncLock });
        }}
      >
        {track.syncLock ? <Link2 size={12} /> : <Link2Off size={12} />}
      </button>
      {video ? (
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={!track.output}
          aria-label="Toggle Track Output"
          title="Toggle Track Output"
          onClick={() => {
            change('Track Output', { output: !track.output });
          }}
        >
          {track.output ? <Eye size={12} /> : <EyeOff size={12} />}
        </button>
      ) : (
        <>
          <button
            type="button"
            className={styles.chip}
            data-mute
            aria-pressed={!track.output}
            title="Mute Track"
            onClick={() => {
              change('Mute Track', { output: !track.output });
            }}
          >
            M
          </button>
          <button
            type="button"
            className={styles.chip}
            data-solo
            aria-pressed={track.solo}
            title="Solo Track"
            onClick={() => {
              change('Solo Track', { solo: !track.solo });
            }}
          >
            S
          </button>
          <VoiceOverButton track={track} />
        </>
      )}
      {renaming ? (
        <input
          className={styles.nameInput}
          defaultValue={track.name}
          autoFocus
          onBlur={(event) => {
            const name = event.currentTarget.value.trim();
            if (name && name !== track.name) change('Rename Track', { name });
            setRenaming(false);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') setRenaming(false);
          }}
        />
      ) : (
        <span
          className={styles.trackName}
          onDoubleClick={() => {
            setRenaming(true);
          }}
        >
          {track.height >= 40 ? track.name : ''}
        </span>
      )}
      <div className={styles.resize} onPointerDown={resize} />
    </div>
  );
}
