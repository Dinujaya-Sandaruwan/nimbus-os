/**
 * Image › Adjustments: an adjustment's settings, previewed on the layer
 * (or mask) as they change and applied as one step on OK.
 */
import { useEffect, useMemo, useState } from 'react';

import {
  ADJUSTMENT_NAMES,
  applyAdjustment,
  defaultAdjustment,
  type Adjustment,
  type AdjustmentKind,
} from '../../engine/adjustments';
import { autoTone, histogram } from '../../engine/histogram';
import { clonePixels } from '../../engine/pixels';
import type { ToolApi } from '../../tools/types';
import { AdjustmentEditor } from './adjustment-editors';
import { Dialog, DialogButton } from './Dialog';
import { useTargetPreview } from './use-target-preview';

/** Histograms sample about this many pixels, which is plenty for a graph. */
const SAMPLES = 250_000;

const WIDE: ReadonlySet<AdjustmentKind> = new Set(['levels', 'curves']);

export function AdjustmentDialog({
  api,
  kind,
  onClose,
}: {
  api: ToolApi;
  kind: AdjustmentKind;
  onClose: () => void;
}) {
  const [value, setValue] = useState<Adjustment>(() => defaultAdjustment(kind));
  const op = useMemo(
    () => (pixels: Parameters<typeof applyAdjustment>[0]) =>
      applyAdjustment(clonePixels(pixels), value),
    [value],
  );
  const preview = useTargetPreview(api, op);
  const [counts] = useState(() => {
    const pixels = preview.target?.pixels;
    if (!pixels) return null;
    return histogram(pixels, Math.max(1, Math.floor((pixels.width * pixels.height) / SAMPLES)));
  });

  const missing = !preview.target;
  useEffect(() => {
    if (missing) onClose();
  }, [missing, onClose]);
  if (missing) return null;

  const name = ADJUSTMENT_NAMES[kind];
  return (
    <Dialog
      title={name}
      width={WIDE.has(kind) ? 340 : 320}
      preview={{ on: preview.on, toggle: preview.setOn, working: preview.working }}
      onOk={() => {
        preview.apply(name);
        onClose();
      }}
      onCancel={() => {
        preview.cancel();
        onClose();
      }}
      extra={
        <>
          {kind === 'levels' && counts && (
            <DialogButton onClick={() => setValue(autoTone(counts))}>Auto</DialogButton>
          )}
          <DialogButton onClick={() => setValue(defaultAdjustment(kind))}>Reset</DialogButton>
        </>
      }
    >
      <AdjustmentEditor value={value} onChange={setValue} histogram={counts} />
    </Dialog>
  );
}
