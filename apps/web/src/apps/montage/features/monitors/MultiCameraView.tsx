/**
 * The Program monitor's Multi-Camera view, beside the program: every
 * angle of the multi-camera clip under the playhead, the one it shows
 * outlined (red while playing). Clicking an angle, or pressing its number,
 * switches to it.
 */
import { useMemo } from 'react';

import { multiCameraClipAt } from '../../shared/edit/multicam';
import type { Sequence } from '../../shared/model/types';
import { sequenceView, useMontage, useMontageStore } from '../../shared/store/store';
import { switchCamera } from './actions';
import { cameraGrid, gridFrame } from './multicam';
import styles from './Monitor.module.css';
import { Viewer } from './Viewer';

const percent = (fraction: number) => `${String(fraction * 100)}%`;

export function MultiCameraView({ sequence }: { sequence: Sequence }) {
  const store = useMontageStore();
  const project = useMontage((s) => s.project);
  const playhead = useMontage((s) => sequenceView(s, sequence.id).playhead);
  const live = useMontage((s) => s.playback?.monitor === 'program');
  const clip = multiCameraClipAt(project, sequence, playhead);
  const grid = useMemo(() => (clip ? cameraGrid(project, clip) : null), [project, clip]);
  const frame = grid && clip ? gridFrame(grid, sequence, clip, playhead) : 0;
  return (
    <Viewer
      monitor="program"
      sequence={grid?.sequence ?? null}
      frame={frame}
      empty="No multi-camera clip at the playhead."
      secondary
    >
      {grid?.cells.map((cell) => (
        <button
          key={cell.camera}
          type="button"
          className={styles.camera}
          style={{
            left: percent(cell.left),
            top: percent(cell.top),
            width: percent(cell.width),
            height: percent(cell.height),
          }}
          aria-label={`Camera ${String(cell.camera + 1)}: ${cell.name}`}
          aria-pressed={cell.camera === grid.current}
          data-current={cell.camera === grid.current || undefined}
          data-live={live || undefined}
          // Switching on press, and never taking the focus, so Space
          // still plays and stops the program.
          tabIndex={-1}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            switchCamera(store, cell.camera);
          }}
        >
          <span className={styles.cameraName}>{`${String(cell.camera + 1)} ${cell.name}`}</span>
        </button>
      ))}
    </Viewer>
  );
}
