import { STAGE_GAP, STAGE_WIDTH } from '@/apps/saano/shared/layout';
import type { AppWindowOptions } from '@/apps/types';
import type { Bounds } from '@/shell/window/geometry';

/** Space kept between a game window and the work area's edges. */
const MARGIN = 12;

/**
 * Where a game Saano plays opens: at its usual size (smaller if it must
 * be), just to his left and centred top to bottom, so he can watch it.
 */
export function gameBounds(work: Bounds, size: Pick<AppWindowOptions, 'width' | 'height'>): Bounds {
  const right = work.x + work.width - STAGE_WIDTH - STAGE_GAP;
  const width = Math.max(1, Math.min(size.width, right - work.x - MARGIN));
  const height = Math.max(1, Math.min(size.height, work.height - MARGIN * 2));
  return {
    x: Math.round(Math.max(work.x + MARGIN, right - width)),
    y: Math.round(work.y + (work.height - height) / 2),
    width: Math.round(width),
    height: Math.round(height),
  };
}
