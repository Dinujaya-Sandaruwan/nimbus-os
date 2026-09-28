/**
 * The Source monitor: one clip from the Project panel or the Timeline, to
 * mark and cut into the sequence with Insert and Overwrite. Its keys work
 * while it has the focus, on the clip rather than the sequence.
 */
import { ArrowDownFromLine, ArrowDownToLine } from 'lucide-react';

import { editFromSource } from '../../shared/commands/sequence';
import { matches, typing } from '../../shared/commands/shortcuts';
import { getSource } from '../../shared/model/lookup';
import { deckFor } from '../../shared/playback/player';
import { useMontage, useMontageStore, type MontageStore } from '../../shared/store/store';
import * as act from './actions';
import { Monitor, MonitorButton } from './Monitor';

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
