/**
 * The Text panel's Captions, as in Premiere: a caption track's captions
 * in time order with their in and out points and words to edit, buttons
 * to add captions and tracks and to import and export caption files, and
 * the track's style. Clicking a caption selects it and moves the playhead
 * to it; the one under the playhead is marked and kept in view.
 */
import { Download, Import, ListPlus, MessageSquarePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import { useWindow } from '@/shell/window/WindowContext';

import {
  addCaptionAtPlayhead,
  clearSelectedCaptions,
  EDIT_CAPTION,
  newCaptionTrack,
} from '../../shared/commands/captions';
import { commitEdit, setPlayhead } from '../../shared/commands/sequence';
import {
  captionAt,
  captionEnd,
  setCaptionText,
  shownCaptionTrack,
} from '../../shared/edit/captions';
import { getSequence } from '../../shared/model/lookup';
import type { Caption, CaptionTrack, Id } from '../../shared/model/types';
import { sequenceView, useMontage, useMontageStore } from '../../shared/store/store';
import { formatTimecode, type FrameRate } from '../../shared/time';
import { exportCaptionFile, importCaptionFile } from './actions';
import styles from './Captions.module.css';
import { CaptionStyle } from './CaptionStyle';

/** A caption's words, whose typing is one Edit Caption step while it has focus. */
function CaptionText({
  caption,
  locked,
  onFocus,
}: {
  caption: Caption;
  locked: boolean;
  onFocus: () => void;
}) {
  const store = useMontageStore();
  const started = useRef(false);
  return (
    <textarea
      className={styles.text}
      aria-label="Caption text"
      placeholder="Type a caption"
      rows={Math.max(1, caption.text.split('\n').length)}
      value={caption.text}
      readOnly={locked}
      onFocus={() => {
        started.current = false;
        onFocus();
      }}
      onChange={(event) => {
        const text = event.currentTarget.value;
        commitEdit(
          store,
          EDIT_CAPTION,
          (s) => setCaptionText(s, caption.id, text),
          started.current,
        );
        started.current = true;
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') event.currentTarget.blur();
      }}
    />
  );
}

interface ListProps {
  track: CaptionTrack;
  rate: FrameRate;
  playhead: number;
}

function CaptionList({ track, rate, playhead }: ListProps) {
  const store = useMontageStore();
  const selected = useMontage((s) => s.selectedCaptions);
  const list = useRef<HTMLOListElement>(null);
  const current = captionAt(track, playhead)?.id;

  // Keep the caption being played in view, unless one is being typed in.
  useEffect(() => {
    const element = list.current;
    if (!current || !element || element.contains(document.activeElement)) return;
    element.querySelector(`[data-id="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const pick = (caption: Caption, add: boolean) => {
    const now = store.getState().selectedCaptions;
    const next = add
      ? now.includes(caption.id)
        ? now.filter((id) => id !== caption.id)
        : [...now, caption.id]
      : [caption.id];
    store.getState().set({ selectedCaptions: next, selectedClips: [] });
    if (!add) setPlayhead(store, caption.start);
  };

  return (
    <ol className={styles.list} ref={list} aria-label="Captions">
      {track.captions.map((caption, index) => (
        <li
          key={caption.id}
          data-id={caption.id}
          className={styles.caption}
          aria-selected={selected.includes(caption.id)}
          data-current={caption.id === current || undefined}
          onPointerDown={(event) => {
            if (event.button !== 0 || event.target instanceof HTMLTextAreaElement) return;
            pick(caption, event.shiftKey || event.ctrlKey || event.metaKey);
          }}
          onContextMenu={(event) => {
            if (!store.getState().selectedCaptions.includes(caption.id)) pick(caption, false);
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
          <div className={styles.times}>
            <span className={styles.number}>{index + 1}</span>
            <span>{formatTimecode(caption.start, rate)}</span>
            <span>{formatTimecode(captionEnd(caption), rate)}</span>
          </div>
          <CaptionText
            caption={caption}
            locked={track.locked}
            onFocus={() => {
              if (!store.getState().selectedCaptions.includes(caption.id)) pick(caption, false);
            }}
          />
        </li>
      ))}
    </ol>
  );
}

export function TextPanel() {
  const store = useMontageStore();
  const { id: windowId } = useWindow();
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const playhead = useMontage((s) => sequenceView(s, s.activeSequenceId).playhead);
  const [picked, setPicked] = useState<Id | null>(null);

  if (!sequence) {
    return <div className={styles.empty}>Open a sequence to caption it.</div>;
  }
  const tracks = sequence.captionTracks;
  const track =
    tracks.find((t) => t.id === picked) ?? shownCaptionTrack(sequence) ?? tracks[0] ?? null;

  const importFile = () => {
    void importCaptionFile(store, windowId);
  };
  const newTrack = () => {
    setPicked(newCaptionTrack(store));
  };

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        {track ? (
          <select
            className={styles.picker}
            aria-label="Captions track"
            value={track.id}
            onChange={(event) => {
              setPicked(event.target.value);
            }}
          >
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        ) : (
          <span className={styles.spacer} />
        )}
        <button
          type="button"
          title="Add caption at the playhead"
          aria-label="Add Caption"
          disabled={track?.locked}
          onClick={() => {
            addCaptionAtPlayhead(store, track?.id);
          }}
        >
          <MessageSquarePlus size={14} />
        </button>
        <button
          type="button"
          title="New captions track"
          aria-label="New Captions Track"
          onClick={newTrack}
        >
          <ListPlus size={14} />
        </button>
        <button
          type="button"
          title="Import captions…"
          aria-label="Import Captions"
          onClick={importFile}
        >
          <Import size={14} />
        </button>
        <button
          type="button"
          title="Export captions"
          aria-label="Export Captions"
          disabled={!track?.captions.length}
          onClick={(event) => {
            const id = track?.id;
            openContextMenu(event, [
              {
                label: 'SubRip Subtitle (.srt)…',
                onSelect: () => void exportCaptionFile(store, windowId, 'srt', id),
              },
              {
                label: 'WebVTT (.vtt)…',
                onSelect: () => void exportCaptionFile(store, windowId, 'vtt', id),
              },
            ]);
          }}
        >
          <Download size={14} />
        </button>
      </div>
      {!track ? (
        <div className={styles.empty}>
          <p>This sequence has no captions.</p>
          <div className={styles.actions}>
            <button type="button" onClick={newTrack}>
              New Captions Track
            </button>
            <button type="button" onClick={importFile}>
              Import Captions…
            </button>
          </div>
        </div>
      ) : track.captions.length ? (
        <CaptionList track={track} rate={sequence.rate} playhead={playhead} />
      ) : (
        <div className={styles.empty}>
          Add a caption at the playhead with the speech-bubble button, or import a caption file.
        </div>
      )}
      {track && (
        <details className={styles.styleSection}>
          <summary>Style</summary>
          <CaptionStyle track={track} />
        </details>
      )}
    </div>
  );
}
