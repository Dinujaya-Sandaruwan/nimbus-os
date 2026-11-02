/**
 * Live previews for dialogs that change the layer's pixels (adjustments,
 * filters, Fill): the operation runs over the paint target shortly after
 * each change and is shown in place; OK commits exactly what was shown.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { afterPaint, isLarge } from '../../commands/busy';
import type { Pixels } from '../../engine/pixels';
import { limitToSelection } from '../../commands/pixels';
import { paintTarget, type PaintTarget } from '../../tools/target';
import type { ToolApi } from '../../tools/types';

export type TargetOp = (pixels: Pixels, target: PaintTarget) => Pixels;

export interface TargetPreview {
  /** Null when the layer can't be changed; the dialog should close. */
  target: PaintTarget | null;
  on: boolean;
  setOn: (on: boolean) => void;
  /** A big layer's preview is being worked out. */
  working: boolean;
  apply: (label: string) => void;
  cancel: () => void;
}

const DELAY = 40;
/** A preview of a big layer blocks for a moment, so wait until the slider rests. */
const LARGE_DELAY = 180;

export function useTargetPreview(api: ToolApi, op: TargetOp): TargetPreview {
  const [target] = useState(() => paintTarget(api));
  const [selection] = useState(() => api.store.getState().doc.selection);
  const [on, setOn] = useState(true);
  const [working, setWorking] = useState(false);
  const last = useRef<{ op: TargetOp; result: Pixels } | null>(null);

  const run = useCallback(
    (which: TargetOp): Pixels | null => {
      if (!target) return null;
      if (last.current?.op === which) return last.current.result;
      const result = limitToSelection(target, which(target.pixels, target), selection);
      last.current = { op: which, result };
      return result;
    },
    [target, selection],
  );

  useEffect(() => {
    if (!target) return;
    if (!on) {
      api.store.getState().clearPreview();
      return;
    }
    const large = isLarge(api.store.getState().doc);
    let stale = false;
    const handle = window.setTimeout(
      () =>
        void (async () => {
          if (large) {
            // Let the spinner reach the screen before the page blocks.
            setWorking(true);
            await afterPaint();
            if (stale) return;
          }
          const result = run(op);
          if (result) {
            target.show(result, { x: 0, y: 0, width: result.width, height: result.height });
          }
          setWorking(false);
        })(),
      large ? LARGE_DELAY : DELAY,
    );
    return () => {
      stale = true;
      window.clearTimeout(handle);
    };
  }, [api, target, op, on, run]);

  const apply = (label: string) => {
    const result = run(op);
    if (!target || !result) return;
    target.show(result, { x: 0, y: 0, width: result.width, height: result.height });
    target.finish(result, label);
  };

  const cancel = () => api.store.getState().clearPreview();

  return { target, on, setOn, working: working && on, apply, cancel };
}
