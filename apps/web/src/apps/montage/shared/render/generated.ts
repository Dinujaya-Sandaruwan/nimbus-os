/**
 * Pictures Montage draws itself: colour mattes, black video, SMPTE colour
 * bars and the counting leader. Unchanging ones are drawn once and kept.
 */
import type { Picture } from '../media/frames';
import type { GeneratedItem } from '../model/types';

const kept = new Map<string, Picture>();
const MAX_KEPT = 16;

function canvas(width: number, height: number) {
  const surface = new OffscreenCanvas(Math.max(1, width), Math.max(1, height));
  const context = surface.getContext('2d');
  if (!context) throw new Error("Montage can't draw generated pictures here.");
  return { surface, context };
}

/** SMPTE colour bars: seven bars, a strip of reverse bars and the PLUGE row. */
function drawBars(context: OffscreenCanvasRenderingContext2D, width: number, height: number) {
  const top = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
  const middle = ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'];
  const bar = width / 7;
  const topHeight = Math.round(height * 0.67);
  const middleHeight = Math.round(height * 0.08);
  top.forEach((color, i) => {
    context.fillStyle = color;
    context.fillRect(Math.floor(i * bar), 0, Math.ceil(bar), topHeight);
  });
  middle.forEach((color, i) => {
    context.fillStyle = color;
    context.fillRect(Math.floor(i * bar), topHeight, Math.ceil(bar), middleHeight);
  });
  const bottom = topHeight + middleHeight;
  const pluge: [string, number][] = [
    ['#00214c', 1.25],
    ['#ffffff', 1.25],
    ['#32006a', 1.25],
    ['#131313', 1.25],
    ['#090909', 1 / 3],
    ['#131313', 1 / 3],
    ['#1d1d1d', 1 / 3],
    ['#131313', 1],
  ];
  let x = 0;
  for (const [color, bars] of pluge) {
    context.fillStyle = color;
    context.fillRect(Math.floor(x), bottom, Math.ceil(bars * bar), height - bottom);
    x += bars * bar;
  }
}

/** A counting leader: a sweep counting down from 8 to 2, then black. */
function drawLeader(
  context: OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
) {
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, height);
  if (time >= 7) return;
  const count = 8 - Math.floor(time);
  const turn = time - Math.floor(time);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.hypot(width, height);
  context.fillStyle = '#9a9a9a';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#5c5c5c';
  context.beginPath();
  context.moveTo(cx, cy);
  context.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + turn * Math.PI * 2);
  context.closePath();
  context.fill();
  context.strokeStyle = '#fff';
  context.lineWidth = Math.max(2, height / 120);
  const ring = height * 0.36;
  for (const r of [ring, ring * 0.86]) {
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(0, cy);
  context.lineTo(width, cy);
  context.moveTo(cx, 0);
  context.lineTo(cx, height);
  context.stroke();
  context.fillStyle = '#fff';
  context.font = `bold ${String(Math.round(height * 0.5))}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(count), cx, cy + height * 0.02);
}

/** Clear pictures for graphics to draw their layers on, one per size. */
const clear = new Map<string, Picture>();

function clearPicture(width: number, height: number): Picture {
  const key = `${String(width)}x${String(height)}`;
  let picture = clear.get(key);
  if (!picture) {
    picture = { image: canvas(width, height).surface, width, height };
    clear.set(key, picture);
  }
  return picture;
}

/** The picture a generated item shows `time` seconds in; null for ones without a picture. */
export function generatedFrame(item: GeneratedItem, time: number): Picture | null {
  const { width, height } = item;
  if (item.generator === 'transparent-video' || item.generator === 'adjustment-layer') return null;
  if (item.generator === 'graphic') return clearPicture(width, height);
  const moving = item.generator === 'counting-leader';
  const key = moving ? null : `${item.generator}|${item.color}|${String(width)}x${String(height)}`;
  const known = key ? kept.get(key) : undefined;
  if (known) return known;
  const { surface, context } = canvas(width, height);
  if (item.generator === 'bars-and-tone') drawBars(context, width, height);
  else if (moving) drawLeader(context, width, height, time);
  else {
    context.fillStyle = item.generator === 'color-matte' ? item.color : '#000';
    context.fillRect(0, 0, width, height);
  }
  const picture: Picture = { image: surface, width, height };
  if (key) {
    kept.set(key, picture);
    if (kept.size > MAX_KEPT) {
      const [oldest] = kept.keys();
      if (oldest !== undefined) kept.delete(oldest);
    }
  }
  return picture;
}
