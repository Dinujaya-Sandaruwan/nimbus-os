/**
 * The Markers panel, as in Premiere: the active sequence's markers in
 * time order with their colour, name, in and out points, duration and
 * comments, all editable in place. Colour chips and a search box narrow
 * the list; clicking a marker moves the playhead to it, and the one the
 * playhead is on is marked and kept in view.
 */
import { BookmarkPlus, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { commitEdit, setPlayhead } from '../../shared/commands/sequence';
import {
  addSequenceMarker,
  createMarker,
  removeSequenceMarkers,
  updateSequenceMarker,
} from '../../shared/edit/markers';
import { markerColor } from '../../shared/model/labels';
import { getSequence } from '../../shared/model/lookup';
import type { Id, Marker, MarkerColor, Sequence } from '../../shared/model/types';
import { sequenceView, useMontage, useMontageStore } from '../../shared/store/store';
import { formatTimecode, parseTimecode } from '../../shared/time';
import { filterMarkers, MARKER_COLORS, MARKER_TYPES, markerAt } from './filter';
import styles from './Markers.module.css';

const EDIT_MARKER = 'Edit Marker';

const colorName = (color: MarkerColor) => color.charAt(0).toUpperCase() + color.slice(1);

/** Typed words: all the typing while it has the focus is one Edit Marker step. */
function MarkerText({
  marker,
  field,
  multiline = false,
  onFocus,
}: {
  marker: Marker;
  field: 'name' | 'comment';
  multiline?: boolean;
  onFocus: () => void;
}) {
  const store = useMontageStore();
  const started = useRef(false);
  const props = {
    className: field === 'name' ? styles.name : styles.comment,
    'aria-label': field === 'name' ? 'Marker name' : 'Marker comments',
    placeholder: field === 'name' ? 'Name' : 'Comments',
    value: marker[field],
    spellCheck: field === 'comment',
    onFocus: () => {
      started.current = false;
      onFocus();
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.currentTarget.value;
      commitEdit(
        store,
        EDIT_MARKER,
        (s) => updateSequenceMarker(s, marker.id, { [field]: value }),
        started.current,
      );
      started.current = true;
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      event.stopPropagation();
      if (event.key === 'Escape' || (event.key === 'Enter' && !multiline)) {
        event.currentTarget.blur();
      }
    },
  };
  return multiline ? (
    <textarea {...props} rows={Math.max(1, marker.comment.split('\n').length)} />
  ) : (
    <input {...props} />
  );
}

/** The marker's length as a timecode to type over; 0 makes it a point again. */
function DurationField({ marker, sequence }: { marker: Marker; sequence: Sequence }) {
  const store = useMontageStore();
  const shown = formatTimecode(marker.duration, sequence.rate);
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    const parsed = text === null ? null : parseTimecode(text, sequence.rate);
    if (parsed !== null && parsed >= 0 && parsed !== marker.duration) {
      commitEdit(store, EDIT_MARKER, (s) =>
        updateSequenceMarker(s, marker.id, { duration: parsed }),
      );
    }
    setText(null);
  };
  return (
    <input
      className={styles.duration}
      aria-label="Marker duration"
      title="Duration"
      spellCheck={false}
      value={text ?? shown}
      onFocus={(event) => {
        setText(shown);
        event.currentTarget.select();
      }}
      onChange={(event) => {
        setText(event.target.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setText(null);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function markerEntries(
  marker: Marker,
  set: (settings: Partial<Omit<Marker, 'id'>>) => void,
  clear: () => void,
): MenuEntry[] {
  return [
    ...MARKER_COLORS.map((color): MenuEntry => ({
      label: colorName(color),
      checked: marker.color === color,
      icon: <span className={styles.chip} style={{ background: markerColor(color) }} />,
      onSelect: () => {
        set({ color });
      },
    })),
    { type: 'separator' },
    ...MARKER_TYPES.map(([type, label]): MenuEntry => ({
      label,
      checked: marker.type === type,
      onSelect: () => {
        set({ type });
      },
    })),
    { type: 'separator' },
    { label: 'Clear', onSelect: clear },
  ];
}

interface ListProps {
  sequence: Sequence;
  markers: Marker[];
  playhead: number;
}

function MarkerList({ sequence, markers, playhead }: ListProps) {
  const store = useMontageStore();
  const list = useRef<HTMLOListElement>(null);
  const [selected, setSelected] = useState<readonly Id[]>([]);
  const current = markerAt(sequence.markers, playhead)?.id;

  // Keep the marker being played in view, unless one is being typed in.
  useEffect(() => {
    const element = list.current;
    if (!current || !element || element.contains(document.activeElement)) return;
    element.querySelector(`[data-id="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const pick = (marker: Marker, add: boolean) => {
    setSelected((now) =>
      add
        ? now.includes(marker.id)
          ? now.filter((id) => id !== marker.id)
          : [...now, marker.id]
        : [marker.id],
    );
    if (!add) setPlayhead(store, marker.time);
  };
  const clear = (ids: readonly Id[]) => {
    commitEdit(store, 'Clear Marker', (s) => removeSequenceMarkers(s, new Set(ids)));
    setSelected([]);
  };

  return (
    <ol
      className={styles.list}
      ref={list}
      aria-label="Markers"
      tabIndex={-1}
      onKeyDown={(event) => {
        if ((event.key === 'Delete' || event.key === 'Backspace') && selected.length) {
          event.stopPropagation();
          clear(selected);
        }
      }}
    >
      {markers.map((marker) => {
        const set = (settings: Partial<Omit<Marker, 'id'>>) => {
          commitEdit(store, EDIT_MARKER, (s) => updateSequenceMarker(s, marker.id, settings));
        };
        const menu = (event: React.MouseEvent) => {
          const ids = selected.includes(marker.id) ? selected : [marker.id];
          if (!selected.includes(marker.id)) pick(marker, false);
          openContextMenu(
            event,
            markerEntries(marker, set, () => {
              clear(ids);
            }),
          );
        };
        return (
          <li
            key={marker.id}
            data-id={marker.id}
            className={styles.marker}
            aria-selected={selected.includes(marker.id)}
            data-current={marker.id === current || undefined}
            onPointerDown={(event) => {
              const target = event.target as HTMLElement;
              if (event.button !== 0 || target.closest('input, textarea, button')) return;
              pick(marker, event.shiftKey || event.ctrlKey || event.metaKey);
              list.current?.focus({ preventScroll: true });
            }}
            onContextMenu={menu}
          >
            <div className={styles.head}>
              <button
                type="button"
                className={styles.swatch}
                style={{ background: markerColor(marker.color) }}
                aria-label={`Marker colour: ${colorName(marker.color)}`}
                title="Colour and type"
                onClick={menu}
              />
              <MarkerText
                marker={marker}
                field="name"
                onFocus={() => {
                  if (!selected.includes(marker.id)) pick(marker, false);
                }}
              />
            </div>
            <div className={styles.times}>
              <span title="In">{formatTimecode(marker.time, sequence.rate)}</span>
              <span title="Out">
                {formatTimecode(marker.time + marker.duration, sequence.rate)}
              </span>
              <DurationField marker={marker} sequence={sequence} />
            </div>
            <MarkerText
              marker={marker}
              field="comment"
              multiline
              onFocus={() => {
                if (!selected.includes(marker.id)) pick(marker, false);
              }}
            />
          </li>
        );
      })}
    </ol>
  );
}

export function MarkersPanel() {
  const store = useMontageStore();
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const playhead = useMontage((s) => sequenceView(s, s.activeSequenceId).playhead);
  const [colors, setColors] = useState<ReadonlySet<MarkerColor>>(new Set());
  const [text, setText] = useState('');

  if (!sequence) {
    return <div className={styles.empty}>Open a sequence to see its markers.</div>;
  }
  const shown = filterMarkers(sequence.markers, { colors, text });

  const addMarker = () => {
    if (sequence.markers.some((m) => m.time === playhead)) return;
    commitEdit(store, 'Add Marker', (s) => addSequenceMarker(s, createMarker(playhead)));
  };
  const toggle = (color: MarkerColor) => {
    setColors((now) => {
      const next = new Set(now);
      if (!next.delete(color)) next.add(color);
      return next;
    });
  };

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={12} />
          <input
            type="search"
            aria-label="Search markers"
            placeholder="Search"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
            }}
          />
        </label>
        <button
          type="button"
          className={styles.add}
          title="Add marker at the playhead"
          aria-label="Add Marker"
          onClick={addMarker}
        >
          <BookmarkPlus size={14} />
        </button>
      </div>
      <div className={styles.colors} role="group" aria-label="Show marker colours">
        {MARKER_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            className={styles.filter}
            style={{ background: markerColor(color) }}
            aria-pressed={colors.has(color)}
            aria-label={colorName(color)}
            title={`Show ${colorName(color).toLowerCase()} markers`}
            onClick={() => {
              toggle(color);
            }}
          />
        ))}
      </div>
      {shown.length ? (
        <MarkerList sequence={sequence} markers={shown} playhead={playhead} />
      ) : (
        <div className={styles.empty}>
          {sequence.markers.length
            ? 'No markers match.'
            : 'Add a marker at the playhead with M or the bookmark button.'}
        </div>
      )}
    </div>
  );
}
