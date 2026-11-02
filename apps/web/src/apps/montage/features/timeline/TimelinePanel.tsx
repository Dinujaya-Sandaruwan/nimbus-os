/**
 * The Timeline panel: a tab per open sequence, the playhead timecode and
 * toggles, the ruler, track headers and lanes, and a horizontal scrollbar.
 * The wheel scrolls; with Ctrl or Alt it zooms around the pointer.
 */
import { Bookmark, Link, Magnet, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { addMarker, setPlayhead } from '../../shared/commands/sequence';
import { useOfflineItems } from '../../shared/media/offline';
import { getSequence, sequenceDuration } from '../../shared/model/lookup';
import type { Id, Sequence } from '../../shared/model/types';
import {
  sequenceView,
  useMontage,
  useMontageStore,
  type SequenceView,
} from '../../shared/store/store';
import { formatTimecode, parseTimecode } from '../../shared/time';
import { selectClips, setLaneWidth } from './actions';
import { CaptionTracks } from './CaptionTracks';
import { EmptyTimeline } from './EmptyTimeline';
import { frameAtX, zoomAround } from './geometry';
import { Lanes } from './Lanes';
import { laneContextMenu } from './menu';
import { rowAt, trackRows } from './rows';
import { Ruler } from './Ruler';
import styles from './Timeline.module.css';
import { TrackHeader } from './TrackHeader';

function Tabs() {
  const store = useMontageStore();
  const project = useMontage((s) => s.project);
  const open = useMontage((s) => s.openSequences);
  const activeId = useMontage((s) => s.activeSequenceId);
  return (
    <div className={styles.tabs} role="tablist">
      {open.map((id) => {
        const sequence = getSequence(project, id);
        if (!sequence) return null;
        return (
          <div
            key={id}
            role="tab"
            className={styles.tab}
            aria-selected={id === activeId}
            onPointerDown={() => {
              if (id !== activeId)
                store.getState().set({ activeSequenceId: id, selectedClips: [] });
            }}
          >
            <span className={styles.tabName}>{sequence.name}</span>
            <button
              type="button"
              className={styles.close}
              aria-label={`Close ${sequence.name}`}
              onPointerDown={(event) => {
                event.stopPropagation();
              }}
              onClick={() => {
                store.getState().closeSequence(id);
              }}
            >
              <X size={11} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** The playhead's timecode; typing one (or +/- frames) moves the playhead. */
function Timecode({ sequence, playhead }: { sequence: Sequence; playhead: number }) {
  const store = useMontageStore();
  const shown = formatTimecode(playhead, sequence.rate);
  return (
    <input
      key={shown}
      className={styles.timecode}
      defaultValue={shown}
      aria-label="Playhead position"
      spellCheck={false}
      onFocus={(event) => {
        event.currentTarget.select();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.currentTarget.value = shown;
          event.currentTarget.blur();
        }
        if (event.key !== 'Enter') return;
        const frame = parseTimecode(event.currentTarget.value, sequence.rate, playhead);
        if (frame !== null) setPlayhead(store, frame);
        else event.currentTarget.value = shown;
        event.currentTarget.blur();
      }}
    />
  );
}

function Controls({ sequence, view }: { sequence: Sequence; view: SequenceView }) {
  const store = useMontageStore();
  const snapping = useMontage((s) => s.snapping);
  const linked = useMontage((s) => s.linkedSelection);
  return (
    <div className={styles.controls}>
      <Timecode sequence={sequence} playhead={view.playhead} />
      <div className={styles.toggles}>
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={snapping}
          title="Snap in Timeline (S)"
          onClick={() => {
            store.getState().set({ snapping: !snapping });
          }}
        >
          <Magnet size={13} />
        </button>
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={linked}
          title="Linked Selection"
          onClick={() => {
            store.getState().set({ linkedSelection: !linked });
          }}
        >
          <Link size={13} />
        </button>
        <button
          type="button"
          className={styles.toggle}
          title="Add Marker (M)"
          onClick={() => {
            addMarker(store);
          }}
        >
          <Bookmark size={13} />
        </button>
      </div>
    </div>
  );
}

/** How far the lanes can scroll: past the end by most of a screen. */
function contentWidth(sequence: Sequence, view: SequenceView, width: number): number {
  return Math.max(sequenceDuration(sequence) * view.zoom + width * 0.75, view.scroll + width);
}

function Scrollbar({
  sequence,
  view,
  width,
}: {
  sequence: Sequence;
  view: SequenceView;
  width: number;
}) {
  const store = useMontageStore();
  const total = contentWidth(sequence, view, width);
  const thumb = Math.max(20, (width / total) * width);
  const left = (view.scroll / total) * width;
  return (
    <div className={styles.scrollbar}>
      <div
        className={styles.thumb}
        style={{ left, width: thumb }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          const startX = event.clientX;
          const startScroll = view.scroll;
          const target = event.currentTarget;
          const move = (e: PointerEvent) => {
            const scroll = startScroll + ((e.clientX - startX) * total) / width;
            store.getState().updateView(sequence.id, { scroll: Math.max(0, scroll) });
          };
          const up = () => {
            target.removeEventListener('pointermove', move);
            target.removeEventListener('pointerup', up);
          };
          target.addEventListener('pointermove', move);
          target.addEventListener('pointerup', up);
        }}
      />
    </div>
  );
}

function SequenceTimeline({ sequence }: { sequence: Sequence }) {
  const store = useMontageStore();
  const project = useMontage((s) => s.project);
  const view = useMontage((s) => sequenceView(s, sequence.id));
  const offline = useOfflineItems(project);
  const measure = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const layout = trackRows(sequence);

  useLayoutEffect(() => {
    const element = measure.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setWidth(element.clientWidth);
      setLaneWidth(store, element.clientWidth);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [store]);

  // Not a React handler: wheel listeners must be non-passive to stop the page zooming.
  useEffect(() => {
    const element = body.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const current = sequenceView(store.getState(), sequence.id);
      const lanesLeft = measure.current?.getBoundingClientRect().left ?? 0;
      if (event.ctrlKey || event.altKey) {
        event.preventDefault();
        const factor = Math.exp(-event.deltaY * 0.002);
        store
          .getState()
          .updateView(sequence.id, zoomAround(current, factor, event.clientX - lanesLeft));
        return;
      }
      const sideways = event.shiftKey ? event.deltaY || event.deltaX : event.deltaX;
      if (!sideways || (!event.shiftKey && Math.abs(event.deltaX) < Math.abs(event.deltaY))) return;
      event.preventDefault();
      store.getState().updateView(sequence.id, { scroll: Math.max(0, current.scroll + sideways) });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
    };
  }, [store, sequence.id]);

  const onClipMenu = (event: React.MouseEvent, clipId: Id | null) => {
    const box = event.currentTarget.getBoundingClientRect();
    const row = layout.rows[rowAt(layout, event.clientY - box.top)];
    const frame = frameAtX(event.clientX - box.left, view);
    if (clipId && !store.getState().selectedClips.includes(clipId))
      selectClips(store, [clipId], store.getState().linkedSelection);
    openContextMenu(event, laneContextMenu(store, clipId, row?.track.id ?? null, frame));
  };

  return (
    <>
      <div className={styles.top}>
        <Controls sequence={sequence} view={view} />
        <div ref={measure} style={{ minWidth: 0 }}>
          <Ruler sequence={sequence} view={view} playhead={view.playhead} width={width} />
        </div>
        <CaptionTracks sequence={sequence} view={view} width={width} />
      </div>
      <div ref={body} className={styles.body}>
        <div className={styles.grid} style={{ height: layout.height }}>
          <div className={styles.headers}>
            {layout.rows.map(({ track, top }) => (
              <TrackHeader key={track.id} sequence={sequence} view={view} track={track} top={top} />
            ))}
          </div>
          <Lanes
            sequence={sequence}
            view={view}
            width={width}
            offline={offline}
            body={body}
            onClipMenu={onClipMenu}
          />
        </div>
      </div>
      <Scrollbar sequence={sequence} view={view} width={width} />
    </>
  );
}

export function TimelinePanel() {
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  return (
    <div className={styles.panel}>
      <Tabs />
      {sequence ? <SequenceTimeline key={sequence.id} sequence={sequence} /> : <EmptyTimeline />}
    </div>
  );
}
