/**
 * The Source monitor: one clip from the Project panel or the Timeline, to
 * mark and cut into the sequence with Insert and Overwrite, or drag onto
 * the Timeline: the picture drags the marked clip whole, and the handles
 * beside the edit buttons drag only its video or only its audio. Its keys
 * work while it has the focus, on the clip rather than the sequence.
 */
import { ArrowDownFromLine, ArrowDownToLine, AudioLines, Film } from 'lucide-react';
import type { ReactNode } from 'react';

import { editFromSource } from '../../shared/commands/sequence';
import { matches, typing } from '../../shared/commands/shortcuts';
import { setDraggedItems } from '../../shared/dnd';
import { getSource } from '../../shared/model/lookup';
import { hasAudio, hasVideo } from '../../shared/model/sources';
import type { Id, TrackKind } from '../../shared/model/types';
import { deckFor } from '../../shared/playback/player';
import { useMontage, useMontageStore, type MontageStore } from '../../shared/store/store';
import * as act from './actions';
import { Monitor, MonitorButton } from './Monitor';
import styles from './Monitor.module.css';

const KEYS: [string, (store: MontageStore) => void][] = [
  [
    'Left',
    (s) => {
      act.step(s, 'source', -1);
    },
  ],
  [
    'Right',
    (s) => {
      act.step(s, 'source', 1);
    },
  ],
  [
    'Shift+Left',
    (s) => {
      act.step(s, 'source', -5);
    },
  ],
  [
    'Shift+Right',
    (s) => {
      act.step(s, 'source', 5);
    },
  ],
  [
    'Home',
    (s) => {
      act.goToEnd(s, 'source', 'start');
    },
  ],
  [
    'End',
    (s) => {
      act.goToEnd(s, 'source', 'end');
    },
  ],
  [
    'I',
    (s) => {
      act.markIn(s, 'source');
    },
  ],
  [
    'O',
    (s) => {
      act.markOut(s, 'source');
    },
  ],
  [
    'Shift+I',
    (s) => {
      act.goToMark(s, 'source', 'in');
    },
  ],
  [
    'Shift+O',
    (s) => {
      act.goToMark(s, 'source', 'out');
    },
  ],
  [
    'Ctrl+Shift+I',
    (s) => {
      act.clearMarks(s, 'source', 'in');
    },
  ],
  [
    'Ctrl+Shift+O',
    (s) => {
      act.clearMarks(s, 'source', 'out');
    },
  ],
  [
    'Ctrl+Shift+X',
    (s) => {
      act.clearMarks(s, 'source', 'both');
    },
  ],
  [
    'M',
    (s) => {
      act.addMarker(s, 'source');
    },
  ],
];

/** Drags only the clip's video or audio; greyed out when it has none. */
function DragHandle({
  id,
  only,
  enabled,
  children,
}: {
  id: Id | null;
  only: TrackKind;
  enabled: boolean;
  children: ReactNode;
}) {
  const label = only === 'video' ? 'Drag Video Only' : 'Drag Audio Only';
  return (
    <span
      className={styles.button}
      role="img"
      aria-label={label}
      aria-disabled={!enabled || undefined}
      title={label}
      data-drag={enabled || undefined}
      draggable={enabled}
      onDragStart={(event) => {
        if (id) setDraggedItems(event.dataTransfer, [id], only);
      }}
    >
      {children}
    </span>
  );
}

export function SourceMonitor() {
  const store = useMontageStore();
  const item = useMontage((s) => getSource(s.project, s.source.itemId));
  const sequence = useMontage((s) => deckFor(s, 'source')?.sequence ?? null);
  const canEdit = useMontage(
    (s) => item !== null && s.activeSequenceId !== null && s.activeSequenceId !== item.id,
  );
  return (
    <Monitor
      monitor="source"
      sequence={sequence}
      title={item ? item.name : ''}
      empty="Double-click a clip in the Project panel or the Timeline to open it here."
      overlay={
        item && (
          <div
            className={styles.dragPicture}
            draggable
            title="Drag to the Timeline"
            onDragStart={(event) => {
              setDraggedItems(event.dataTransfer, [item.id]);
            }}
          />
        )
      }
      onKeyDown={(event) => {
        if (typing(event.target)) return;
        const found = KEYS.find(([spec]) => matches(spec, event.nativeEvent));
        if (!found) return;
        event.preventDefault();
        event.stopPropagation();
        found[1](store);
      }}
      edits={
        <>
          <DragHandle id={item?.id ?? null} only="video" enabled={item !== null && hasVideo(item)}>
            <Film size={14} />
          </DragHandle>
          <DragHandle id={item?.id ?? null} only="audio" enabled={item !== null && hasAudio(item)}>
            <AudioLines size={14} />
          </DragHandle>
          <MonitorButton
            label="Insert (,)"
            disabled={!canEdit}
            onClick={() => {
              editFromSource(store, 'insert');
            }}
          >
            <ArrowDownToLine size={14} />
          </MonitorButton>
          <MonitorButton
            label="Overwrite (.)"
            disabled={!canEdit}
            onClick={() => {
              editFromSource(store, 'overwrite');
            }}
          >
            <ArrowDownFromLine size={14} />
          </MonitorButton>
        </>
      }
    />
  );
}
