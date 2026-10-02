/** Where Saano stands: at the right edge of the work area, above the dock. */
import type { Bounds } from '@/shell/window/geometry';

import { POSE_HEIGHT, POSE_WIDTH } from './poses';

/** How tall he is drawn. */
export const SAANO_HEIGHT = 280;
export const SAANO_WIDTH = Math.round((SAANO_HEIGHT * POSE_WIDTH) / POSE_HEIGHT);
/** The column he and his speech bubble take at the right of the work area. */
export const STAGE_WIDTH = 250;
/** Space between his column and the window of the game he plays. */
export const STAGE_GAP = 16;

/** Saano's column in a work area. */
export function stageBounds(work: Bounds): Bounds {
  const height = Math.min(SAANO_HEIGHT, work.height);
  return {
    x: work.x + work.width - STAGE_WIDTH,
    y: work.y + work.height - height,
    width: STAGE_WIDTH,
    height,
  };
}
