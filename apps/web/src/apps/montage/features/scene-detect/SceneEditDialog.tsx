/**
 * Clip › Scene Edit Detection, as in Premiere: choose what to do at each
 * scene change, then Analyze reads through the selected clips with a
 * progress bar and Cancel, and makes the edits in one History step.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { active } from '../../shared/commands/sequence';
import type { SceneChoice } from '../../shared/edit/scenes';
import { useMontageStore } from '../../shared/store/store';
import { Dialog } from '../../shared/ui/Dialog';
import { commitScenes, findScenes, sceneTargets } from './actions';
import styles from './SceneEdit.module.css';

const CHOICES: { key: keyof SceneChoice; label: string }[] = [
  { key: 'cut', label: 'Apply a cut at each detected cut point' },
  { key: 'markers', label: 'Create a clip marker at each detected cut point' },
  { key: 'subclips', label: 'Generate subclips in bin for each detected cut point' },
];

type Status = { kind: 'idle' } | { kind: 'running'; progress: number } | { kind: 'none' };

export function SceneEditDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const targets = useMemo(() => sceneTargets(store), [store]);
  const [choice, setChoice] = useState<SceneChoice>({ cut: true, markers: false, subclips: false });
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const controller = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );

  const analyze = async () => {
    const context = active(store);
    if (!context) return;
    const abort = new AbortController();
    controller.current = abort;
    setStatus({ kind: 'running', progress: 0 });
    try {
      const found = await findScenes(
        targets,
        context.sequence,
        (progress) => {
          if (!abort.signal.aborted) setStatus({ kind: 'running', progress });
        },
        abort.signal,
      );
      if (abort.signal.aborted) return;
      if (commitScenes(store, found, choice)) onClose();
      else setStatus({ kind: 'none' });
    } catch (error) {
      if (abort.signal.aborted) return;
      setStatus({ kind: 'idle' });
      throw error;
    }
  };

  const running = status.kind === 'running';
  const percent = running ? Math.round(status.progress * 100) : 0;
  return (
    <Dialog
      title="Scene Edit Detection"
      onOk={() => void analyze()}
      onCancel={onClose}
      okLabel="Analyze"
      pending={running}
      okDisabled={!targets.length || !Object.values(choice).some(Boolean)}
      width={400}
    >
      {!targets.length && (
        <p className={styles.note}>Select video clips to look for scene changes in.</p>
      )}
      <div className={styles.choices}>
        {CHOICES.map(({ key, label }) => (
          <label key={key} className={styles.check}>
            <input
              type="checkbox"
              checked={choice[key]}
              disabled={running}
              onChange={(event) => {
                setChoice((c) => ({ ...c, [key]: event.target.checked }));
              }}
            />
            {label}
          </label>
        ))}
      </div>
      {running && (
        <div className={styles.progress} role="status">
          <div
            className={styles.bar}
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className={styles.fill} style={{ width: `${String(percent)}%` }} />
          </div>
          <span className={styles.status}>Analyzing… {percent}%</span>
        </div>
      )}
      {status.kind === 'none' && <p className={styles.note}>No scene changes were found.</p>}
    </Dialog>
  );
}
