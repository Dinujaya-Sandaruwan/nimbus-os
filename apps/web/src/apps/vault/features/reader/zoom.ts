/** How far a picture in the lightbox is zoomed and moved, from where it fits the window. */
export interface Zoom {
  scale: number;
  /** From its place when fitted, in pixels. */
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** What zoom works on: the picture as fitted, and the room it has. */
export interface ZoomRoom {
  picture: Size;
  box: Size;
}

export const FITTED: Zoom = { scale: 1, x: 0, y: 0 };
export const MOST_ZOOM = 8;
/** One press of a zoom key or button. */
export const ZOOM_STEP = 1.25;
/** A click on a fitted picture. */
export const CLICK_ZOOM = 2.5;

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** A picture can be moved only until its edge meets the edge of the room, and not when it fits. */
function kept(zoom: Zoom, { picture, box }: ZoomRoom): Zoom {
  const reach = (size: number, room: number) => Math.max(0, (size * zoom.scale - room) / 2);
  const x = reach(picture.width, box.width);
  const y = reach(picture.height, box.height);
  return { scale: zoom.scale, x: within(zoom.x, -x, x), y: within(zoom.y, -y, y) };
}

/** Zooms keeping still what's under `point`, measured from the middle of the fitted picture. */
export function zoomAround(
  zoom: Zoom,
  factor: number,
  point: { x: number; y: number },
  room: ZoomRoom,
): Zoom {
  const scale = within(zoom.scale * factor, 1, MOST_ZOOM);
  const by = scale / zoom.scale;
  return kept(
    { scale, x: point.x - (point.x - zoom.x) * by, y: point.y - (point.y - zoom.y) * by },
    room,
  );
}

export const moved = (zoom: Zoom, dx: number, dy: number, room: ZoomRoom): Zoom =>
  kept({ scale: zoom.scale, x: zoom.x + dx, y: zoom.y + dy }, room);

/** How much a wheel turn zooms; a pinch arrives as a small wheel turn with Control held. */
export const wheelFactor = (deltaY: number, deltaMode: number, ctrlKey: boolean): number =>
  Math.exp(-deltaY * (deltaMode === 1 ? 16 : 1) * (ctrlKey ? 0.01 : 0.002));
