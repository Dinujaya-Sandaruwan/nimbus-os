/** Smart guides: where a moving box lines up with what's around it. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Guide {
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
}

export interface SnapTargets {
  xs: { at: number; from: number; to: number }[];
  ys: { at: number; from: number; to: number }[];
}

/** The lines others offer to align with: every box's edges and centres, and the slide's. */
export function snapTargets(others: readonly Box[], slide: { w: number; h: number }): SnapTargets {
  const xs: SnapTargets['xs'] = [];
  const ys: SnapTargets['ys'] = [];
  const add = (box: Box) => {
    for (const at of [box.x, box.x + box.w / 2, box.x + box.w])
      xs.push({ at, from: box.y, to: box.y + box.h });
    for (const at of [box.y, box.y + box.h / 2, box.y + box.h])
      ys.push({ at, from: box.x, to: box.x + box.w });
  };
  others.forEach(add);
  xs.push({ at: slide.w / 2, from: 0, to: slide.h });
  ys.push({ at: slide.h / 2, from: 0, to: slide.w });
  xs.push({ at: 0, from: 0, to: slide.h }, { at: slide.w, from: 0, to: slide.h });
  ys.push({ at: 0, from: 0, to: slide.w }, { at: slide.h, from: 0, to: slide.w });
  return { xs, ys };
}

function nearest(
  values: readonly number[],
  targets: readonly { at: number }[],
  tolerance: number,
): number | null {
  let best: number | null = null;
  for (const value of values) {
    for (const target of targets) {
      const delta = target.at - value;
      if (Math.abs(delta) <= tolerance && (best === null || Math.abs(delta) < Math.abs(best)))
        best = delta;
    }
  }
  return best;
}

/** How far to shift `box` to line up, and the guides that then show. */
export function snapBox(
  box: Box,
  targets: SnapTargets,
  tolerance: number,
  edges: { x: number[]; y: number[] } = {
    x: [box.x, box.x + box.w / 2, box.x + box.w],
    y: [box.y, box.y + box.h / 2, box.y + box.h],
  },
): { dx: number; dy: number; guides: Guide[] } {
  const dx = nearest(edges.x, targets.xs, tolerance) ?? 0;
  const dy = nearest(edges.y, targets.ys, tolerance) ?? 0;
  const guides: Guide[] = [];
  const close = (a: number, b: number) => Math.abs(a - b) < 0.01;
  for (const value of edges.x) {
    for (const target of targets.xs) {
      if (!close(target.at, value + dx)) continue;
      guides.push({
        axis: 'x',
        at: target.at,
        from: Math.min(target.from, box.y + dy),
        to: Math.max(target.to, box.y + dy + box.h),
      });
    }
  }
  for (const value of edges.y) {
    for (const target of targets.ys) {
      if (!close(target.at, value + dy)) continue;
      guides.push({
        axis: 'y',
        at: target.at,
        from: Math.min(target.from, box.x + dx),
        to: Math.max(target.to, box.x + dx + box.w),
      });
    }
  }
  return { dx, dy, guides };
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Moves a resized box so the handle's opposite stays where it was, when turned. */
export function resizeBox(
  start: Box & { rot: number },
  sx: -1 | 0 | 1,
  sy: -1 | 0 | 1,
  pointer: { x: number; y: number },
  keepAspect: boolean,
  fromCentre: boolean,
): Box {
  const angle = rad(start.rot);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = start.x + start.w / 2;
  const cy = start.y + start.h / 2;
  // The fixed point: the opposite handle, or the centre with Ctrl held.
  const lx = fromCentre ? 0 : (-sx * start.w) / 2;
  const ly = fromCentre ? 0 : (-sy * start.h) / 2;
  const ax = cx + lx * cos - ly * sin;
  const ay = cy + lx * sin + ly * cos;
  const dx = pointer.x - ax;
  const dy = pointer.y - ay;
  const px = dx * cos + dy * sin;
  const py = -dx * sin + dy * cos;
  const span = fromCentre ? 2 : 1;
  let w = sx ? Math.max(1, sx * px * span) : start.w;
  let h = sy ? Math.max(1, sy * py * span) : start.h;
  if (keepAspect && start.w > 0 && start.h > 0) {
    const ratio = start.w / start.h;
    if (sx && sy) {
      if (w / start.w > h / start.h) h = w / ratio;
      else w = h * ratio;
    } else if (sx) h = w / ratio;
    else w = h * ratio;
  }
  const offsetX = fromCentre ? 0 : (sx * w) / 2;
  const offsetY = fromCentre ? 0 : (sy * h) / 2;
  const ncx = ax + offsetX * cos - offsetY * sin;
  const ncy = ay + offsetX * sin + offsetY * cos;
  return { x: ncx - w / 2, y: ncy - h / 2, w, h };
}
