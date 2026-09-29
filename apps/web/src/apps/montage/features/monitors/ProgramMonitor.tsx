/** The Program monitor: the active sequence, as the Timeline plays it. */
import { ArrowUpFromLine, ArrowUpToLine, Camera } from 'lucide-react';

import { active, liftOrExtract } from '../../shared/commands/sequence';
import { getSequence } from '../../shared/model/lookup';
import { useMontage, useMontageStore } from '../../shared/store/store';
import { GraphicsOverlay } from './GraphicsOverlay';
import { MaskOverlay } from './MaskOverlay';
import { Monitor, MonitorButton } from './Monitor';
import styles from './Monitor.module.css';

/** Premiere's voice-over cues: the countdown, then a recording badge. */
function RecordingCue({ sequenceId }: { sequenceId: string }) {
  const recording = useMontage((s) => s.recording);
  if (recording?.sequenceId !== sequenceId) return null;
  return recording.countdown === null ? (
    <div className={styles.recording}>Recording…</div>
  ) : (
    <div className={styles.countdown} aria-live="assertive">
      {recording.countdown}
    </div>
  );
}

export function ProgramMonitor() {
  const store = useMontageStore();
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const marked = sequence !== null && (sequence.inPoint !== null || sequence.outPoint !== null);
  return (
    <Monitor
      monitor="program"
      sequence={sequence}
      empty="Open a sequence to see it here."
      overlay={
        sequence && (
          <>
            <GraphicsOverlay sequence={sequence} />
            <MaskOverlay sequence={sequence} />
            <RecordingCue sequenceId={sequence.id} />
          </>
        )
      }
      edits={
        <>
          <MonitorButton
            label="Lift (;)"
            disabled={!marked}
            onClick={() => {
              liftOrExtract(store, 'lift');
            }}
          >
            <ArrowUpFromLine size={14} />
          </MonitorButton>
          <MonitorButton
            label="Extract (')"
            disabled={!marked}
            onClick={() => {
              liftOrExtract(store, 'extract');
            }}
          >
            <ArrowUpToLine size={14} />
          </MonitorButton>
          <MonitorButton
            label="Export Frame (Ctrl+Shift+E)"
            disabled={!sequence}
            onClick={() => {
              const current = active(store);
              if (current)
                store.getState().set({
                  dialog: { kind: 'export-frame', frame: current.view.playhead },
                });
            }}
          >
            <Camera size={14} />
          </MonitorButton>
        </>
      }
    />
  );
}
