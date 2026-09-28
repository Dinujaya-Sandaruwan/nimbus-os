/**
 * An audio track's Voice-over Record button: press to count down and
 * record onto the track while the sequence plays; press again (or stop
 * playing) to keep the take. During the countdown it shows the seconds
 * left, and while recording a level bar of the microphone.
 */
import { Mic } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';

import { recordingLevel, startVoiceOver, stopVoiceOver } from '../../shared/commands/voice-over';
import type { Track } from '../../shared/model/types';
import { useMontage, useMontageStore } from '../../shared/store/store';
import styles from './Timeline.module.css';

/** What went wrong with the microphone or the take, in words. */
function explain(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError')
      return 'Montage isn’t allowed to use the microphone. Allow it in the browser’s site settings and try again.';
    if (error.name === 'NotFoundError')
      return 'No microphone was found. Connect one and try again.';
    if (error.name === 'NotReadableError')
      return 'The microphone is in use by another program, or couldn’t be started.';
  }
  return error instanceof Error ? error.message : String(error);
}

export function VoiceOverButton({ track }: { track: Track }) {
  const store = useMontageStore();
  const { id: windowId } = useWindow();
  const recording = useMontage((s) => s.recording);
  const mine = recording?.trackId === track.id;
  const meter = useRef<HTMLSpanElement>(null);

  // The level bar follows the microphone without re-rendering the header.
  useEffect(() => {
    if (!mine || recording.countdown !== null) return;
    let frame = 0;
    let shown = 0;
    const tick = () => {
      shown = Math.max(recordingLevel(store), shown * 0.9);
      if (meter.current) meter.current.style.transform = `scaleX(${String(shown)})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [mine, recording?.countdown, store]);

  const label = mine ? 'Stop Voice-over Recording' : 'Voice-over Record';
  return (
    <button
      type="button"
      className={`${styles.toggle} ${styles.voiceOver}`}
      aria-pressed={mine}
      aria-label={label}
      title={label}
      data-recording={mine && recording.countdown === null ? '' : undefined}
      disabled={track.locked || (recording !== null && !mine)}
      onClick={() => {
        if (mine) {
          stopVoiceOver(store);
          return;
        }
        void startVoiceOver(store, track.id, (error) => {
          void showDialog({
            title: 'The voice-over couldn’t be recorded',
            message: explain(error),
            windowId,
            buttons: [{ label: 'OK', value: undefined, role: 'default' }],
          });
        });
      }}
    >
      {mine && recording.countdown !== null ? (
        <span className={styles.countdown}>{recording.countdown}</span>
      ) : (
        <Mic size={12} />
      )}
      {mine && recording.countdown === null && <span ref={meter} className={styles.micLevel} />}
    </button>
  );
}
