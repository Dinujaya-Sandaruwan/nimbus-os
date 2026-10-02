/**
 * Caption tracks above the video tracks, as in Premiere: a header per
 * track with its eye, lock and name, and a lane of caption segments.
 * Clicking selects a caption, dragging moves the selected ones, and
 * dragging a segment's edge retimes it. Clicking an empty stretch moves
 * the playhead there.
 */
import { Eye, EyeOff, Lock, LockOpen } from 'lucide-react';
import { useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import {
  addCaptionAtPlayhead,
  clearSelectedCaptions,
  MOVE_CAPTIONS,
  newCaptionTrack,
  TRIM_CAPTION,
} from '../../shared/commands/captions';
import { commitEdit, dragEdit, setPlayhead } from '../../shared/commands/sequence';
import {
  captionEnd,
  moveCaptions,
  removeCaptionTrack,
  retimeCaption,
  setCaptionTrack,
  showCaptionTrack,
} from '../../shared/edit/captions';
import type { Caption, CaptionTrack, Sequence } from '../../shared/model/types';
import {
  useMontage,
  useMontageStore,
  type MontageStore,
  type SequenceView,
} from '../../shared/store/store';
import { frameAtX, xOfFrame } from './geometry';
import styles from './Timeline.module.css';

/** How close to a segment's end, in pixels, a drag retimes it rather than moves it. */
const EDGE = 5;

/** A caption track's menu; the header's also offers Rename. */
function trackMenu(store: MontageStore, track: CaptionTrack, rename?: () => void) {
  return [
    ...(rename ? [{ label: 'Rename', onSelect: rename }] : []),
    {
      label: 'Add Caption',
      disabled: track.locked,
      onSelect: () => {
        addCaptionAtPlayhead(store, track.id);
      },
    },
    { type: 'separator' as const },
    {
      label: 'New Captions Track',
      onSelect: () => {
        newCaptionTrack(store);
      },
    },
    {
      label: 'Delete Captions Track',
      onSelect: () => {
        commitEdit(store, 'Delete Captions Track', (s) => removeCaptionTrack(s, track.id));
      },
    },
  ];
}

function Header({ track }: { track: CaptionTrack }) {
  const store = useMontageStore();
  const [renaming, setRenaming] = useState(false);
  const change = (label: string, patch: { name?: string; locked?: boolean }) => {
    commitEdit(store, label, (s) => setCaptionTrack(s, track.id, patch));
  };
  return (
    <div
      className={styles.captionHeader}
      data-locked={track.locked || undefined}
      onContextMenu={(event) => {
        event.preventDefault();
        openContextMenu(
          event,
          trackMenu(store, track, () => {
            setRenaming(true);
          }),
        );
      }}
    >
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
        className={styles.toggle}
        aria-pressed={!track.shown}
        aria-label="Show Captions Track"
        title={track.shown ? 'Hide these captions' : 'Show these captions'}
        onClick={() => {
          commitEdit(store, track.shown ? 'Hide Captions' : 'Show Captions', (s) =>
            showCaptionTrack(s, track.id, !track.shown),
          );
        }}
      >
        {track.shown ? <Eye size={12} /> : <EyeOff size={12} />}
      </button>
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
          title={track.name}
          onDoubleClick={() => {
            setRenaming(true);
          }}
        >
          {track.name}
        </span>
      )}
    </div>
  );
}

interface LaneProps {
  track: CaptionTrack;
  view: SequenceView;
  width: number;
}

function Lane({ track, view, width }: LaneProps) {
  const store = useMontageStore();
  const selected = useMontage((s) => s.selectedCaptions);

  const select = (caption: Caption, add: boolean) => {
    const current = store.getState().selectedCaptions;
    const next = add
      ? current.includes(caption.id)
        ? current.filter((id) => id !== caption.id)
        : [...current, caption.id]
      : current.includes(caption.id)
        ? current
        : [caption.id];
    store.getState().set({ selectedCaptions: next, selectedClips: [] });
  };

  const drag = (event: React.PointerEvent<HTMLDivElement>, caption: Caption) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    select(caption, event.shiftKey || event.ctrlKey || event.metaKey);
    if (track.locked || event.shiftKey) return;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const box = target.getBoundingClientRect();
    const at = event.clientX - box.left;
    const edge = at < EDGE && box.width > EDGE * 3 ? 'start' : box.width - at < EDGE ? 'end' : null;
    const edit = dragEdit(store, edge ? TRIM_CAPTION : MOVE_CAPTIONS);
    const ids = new Set(store.getState().selectedCaptions);
    const startX = event.clientX;
    const move = (e: PointerEvent) => {
      const delta = Math.round((e.clientX - startX) / view.zoom);
      edit((s) =>
        edge === 'start'
          ? retimeCaption(s, caption.id, caption.start + delta, captionEnd(caption))
          : edge === 'end'
            ? retimeCaption(s, caption.id, caption.start, captionEnd(caption) + delta)
            : moveCaptions(s, ids, delta),
      );
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
  };

  const first = frameAtX(0, view);
  const last = frameAtX(width, view);
  return (
    <div
      className={styles.captionLane}
      data-locked={track.locked || undefined}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const box = event.currentTarget.getBoundingClientRect();
        store.getState().set({ selectedCaptions: [] });
        setPlayhead(store, frameAtX(event.clientX - box.left, view));
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        openContextMenu(event, trackMenu(store, track));
      }}
    >
      {track.captions
        .filter((c) => captionEnd(c) >= first && c.start <= last)
        .map((caption) => {
          const left = xOfFrame(caption.start, view);
          return (
            <div
              key={caption.id}
              className={styles.caption}
              style={{ left, width: Math.max(2, caption.duration * view.zoom) }}
              data-selected={selected.includes(caption.id) || undefined}
              data-empty={!caption.text.trim() || undefined}
              title={caption.text}
              onPointerDown={(event) => {
                drag(event, caption);
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (!store.getState().selectedCaptions.includes(caption.id)) select(caption, false);
                openContextMenu(event, [
                  {
                    label: 'Clear',
                    disabled: track.locked,
                    onSelect: () => {
                      clearSelectedCaptions(store);
                    },
                  },
                ]);
              }}
            >
              {caption.text.trim() ? caption.text.split('\n')[0] : 'Empty caption'}
            </div>
          );
        })}
      <div className={styles.playhead} style={{ left: xOfFrame(view.playhead, view) }} />
    </div>
  );
}

interface Props {
  sequence: Sequence;
  view: SequenceView;
  width: number;
}

/** The sequence's caption tracks, top first, as header and lane pairs in the Timeline's grid. */
export function CaptionTracks({ sequence, view, width }: Props) {
  return sequence.captionTracks.map((track: CaptionTrack) => (
    <CaptionRow key={track.id} track={track} view={view} width={width} />
  ));
}

function CaptionRow(props: LaneProps) {
  return (
    <>
      <Header track={props.track} />
      <Lane {...props} />
    </>
  );
}
