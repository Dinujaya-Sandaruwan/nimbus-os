import { canvasTexture, createCanvas } from './canvas';
import { createRng } from './noise';

export const HAND_FONT = '"Caveat", "Segoe Print", "Bradley Hand", cursive';

const NOTE_COLORS = {
  yellow: '#f5de6a',
  pink: '#f59bb8',
  blue: '#8fd0f0',
  green: '#a8e08c',
} as const;

export type NoteColor = keyof typeof NOTE_COLORS;

/** A square sticky note with a handwritten message. */
export function stickyNoteTexture(lines: string[], color: NoteColor, seed = 1) {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  const rng = createRng(seed);

  ctx.fillStyle = NOTE_COLORS[color];
  ctx.fillRect(0, 0, size, size);

  // Adhesive strip is slightly darker, the free edge catches more light.
  const shade = ctx.createLinearGradient(0, 0, 0, size);
  shade.addColorStop(0, 'rgba(0,0,0,0.10)');
  shade.addColorStop(0.18, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rng() * 0.05})`;
    ctx.fillRect(rng() * size, rng() * size, 1.5, 1.5);
  }

  ctx.fillStyle = '#1f2440';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = lines.length > 2 ? 46 : 54;
  ctx.font = `600 ${fontSize}px ${HAND_FONT}`;
  const top = size / 2 - ((lines.length - 1) * fontSize * 0.95) / 2;
  lines.forEach((line, index) => {
    ctx.save();
    ctx.translate(size / 2 + (rng() - 0.5) * 8, top + index * fontSize * 0.95);
    ctx.rotate((rng() - 0.5) * 0.08);
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });

  return canvasTexture(canvas);
}
