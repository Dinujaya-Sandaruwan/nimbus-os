/** The Program monitor: the active sequence, as the Timeline plays it. */
import { ArrowUpFromLine, ArrowUpToLine, Camera } from 'lucide-react';

import { active, liftOrExtract } from '../../shared/commands/sequence';
import { typing } from '../../shared/commands/shortcuts';
import { getSequence } from '../../shared/model/lookup';
import { useMontage, useMontageStore } from '../../shared/store/store';
import { GraphicsOverlay } from './GraphicsOverlay';
import { switchCamera } from './actions';
import { MaskOverlay } from './MaskOverlay';
import { Monitor, MonitorButton } from './Monitor';
import styles from './Monitor.module.css';
import { MultiCameraView } from './MultiCameraView';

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
  const multiCamera = useMontage((s) => s.monitors.program.multiCamera) && sequence !== null;
  return (
    <Monitor
      monitor="program"
      sequence={sequence}
      empty="Open a sequence to see it here."
      beside={multiCamera && <MultiCameraView sequence={sequence} />}
      onKeyDown={(event) => {
        // 1 to 9 switch angles in the Multi-Camera view, as in Premiere.
        const { key, ctrlKey, metaKey, altKey, shiftKey } = event;
        if (!multiCamera || typing(event.target) || ctrlKey || metaKey || altKey || shiftKey)
          return;
        if (!/^[1-9]$/.test(key)) return;
        event.preventDefault();
        event.stopPropagation();
        switchCamera(store, Number(key) - 1);
      }}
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
