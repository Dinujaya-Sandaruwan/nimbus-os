/** Drawing media pictures and waveforms onto canvases, for thumbnails and timeline clips. */
import type { Peaks } from './waveform';

/** Draws a picture scaled to fit the canvas and centred. */
export function drawPicture(canvas: HTMLCanvasElement, picture: ImageBitmap): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const scale = Math.min(canvas.width / picture.width, canvas.height / picture.height);
  const w = picture.width * scale;
  const h = picture.height * scale;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
}

/**
 * Draws the waveform from `from` to `to` seconds across the canvas in its
 * CSS colour, one lane per channel (two at most). The whole of it by default.
 */
export function drawWaveform(
  canvas: HTMLCanvasElement,
  peaks: Peaks,
  from = 0,
  to = (peaks.channels[0]?.length ?? 0) / peaks.rate,
  /** Linear gain to draw at, so a clip turned down looks turned down. */
  level = 1,
): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = getComputedStyle(canvas).color;
  const lanes = peaks.channels.slice(0, 2);
  const lane = height / lanes.length;
  const first = from * peaks.rate;
  const perPixel = ((to - from) * peaks.rate) / width;
  for (const [index, channel] of lanes.entries()) {
    const middle = lane * index + lane / 2;
    for (let x = 0; x < width; x++) {
      let peak = 0;
      const end = Math.min(channel.length, Math.ceil(first + (x + 1) * perPixel));
      for (let i = Math.max(0, Math.floor(first + x * perPixel)); i < end; i++)
        peak = Math.max(peak, channel[i] ?? 0);
      const h = Math.max(1, Math.min(1, peak * level) * lane * 0.9);
      context.fillRect(x, middle - h / 2, 1, h);
    }
  }
}
