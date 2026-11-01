import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

const SIZE = 512;
const MID = SIZE / 2;

/**
 * The rosette inlaid round the sound hole, for a ring whose outer radius
 * fills the texture (RingGeometry maps its uvs flat, so radius in the
 * texture is radius on the ring). Fine black-and-white purfling lines
 * frame a herringbone band, as on a classic dreadnought.
 */
export function rosetteTexture(inner: number, outer: number): Texture {
  const { canvas, ctx } = createCanvas(SIZE);
  const px = (r: number) => (r / outer) * MID;
  const ring = (r0: number, r1: number, color: string) => {
    ctx.beginPath();
    ctx.arc(MID, MID, px(r1), 0, Math.PI * 2);
    ctx.arc(MID, MID, px(r0), 0, Math.PI * 2, true);
    ctx.fillStyle = color;
    ctx.fill('evenodd');
  };
  const span = outer - inner;
  const at = (f: number) => inner + span * f;

  // Spruce showing between the rings.
  ring(inner * 0.98, outer, '#d39a5c');
  // Inner purfling: black, white, black.
  ring(at(0), at(0.08), '#16100c');
  ring(at(0.08), at(0.13), '#efe6d2');
  ring(at(0.13), at(0.2), '#16100c');
  // Herringbone band: alternating dark and light wedges, slanted.
  const r0 = px(at(0.34));
  const r1 = px(at(0.66));
  const wedges = 260;
  for (let i = 0; i < wedges; i++) {
    const a0 = (i / wedges) * Math.PI * 2;
    const a1 = ((i + 1) / wedges) * Math.PI * 2;
    const slant = (Math.PI * 2) / wedges;
    ctx.beginPath();
    ctx.moveTo(MID + Math.cos(a0) * r0, MID + Math.sin(a0) * r0);
    ctx.lineTo(MID + Math.cos(a0 + slant) * r1, MID + Math.sin(a0 + slant) * r1);
    ctx.lineTo(MID + Math.cos(a1 + slant) * r1, MID + Math.sin(a1 + slant) * r1);
    ctx.lineTo(MID + Math.cos(a1) * r0, MID + Math.sin(a1) * r0);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#3a2416' : '#d8c6a0';
    ctx.fill();
  }
  ring(at(0.3), at(0.34), '#16100c');
  ring(at(0.66), at(0.7), '#16100c');
  // Outer purfling.
  ring(at(0.8), at(0.87), '#16100c');
  ring(at(0.87), at(0.92), '#efe6d2');
  ring(at(0.92), at(1), '#16100c');
  return canvasTexture(canvas);
}

/**
 * Looking into the sound hole: the dark inside of the body, lit only a
 * little on the far side where light through the hole lands, with the back's
 * cross braces and the maker's paper label catching it. The rim darkens
 * where the hole's own edge shades the inside.
 */
export function soundHoleTexture(): Texture {
  const { canvas, ctx } = createCanvas(SIZE);
  ctx.fillStyle = '#070504';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Light falling in from above lands on the lower part of the back.
  const pool = ctx.createRadialGradient(MID, SIZE * 0.72, 0, MID, SIZE * 0.72, SIZE * 0.55);
  pool.addColorStop(0, 'rgba(92,58,32,0.85)');
  pool.addColorStop(1, 'rgba(92,58,32,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Back braces: soft-edged bars running across the back, lit on top.
  for (const y of [0.3, 0.78]) {
    const top = SIZE * y;
    const bar = ctx.createLinearGradient(0, top - 14, 0, top + 14);
    bar.addColorStop(0, 'rgba(130,88,52,0)');
    bar.addColorStop(0.3, `rgba(130,88,52,${y > 0.5 ? 0.75 : 0.35})`);
    bar.addColorStop(0.6, `rgba(40,24,14,${y > 0.5 ? 0.6 : 0.4})`);
    bar.addColorStop(1, 'rgba(40,24,14,0)');
    ctx.fillStyle = bar;
    ctx.fillRect(0, top - 14, SIZE, 28);
  }

  // The maker's label, a pale slip glued to the back, just in view.
  ctx.save();
  ctx.translate(MID + 30, SIZE * 0.55);
  ctx.rotate(-0.04);
  ctx.fillStyle = 'rgba(112,94,70,0.6)';
  ctx.fillRect(-56, -28, 112, 56);
  ctx.fillStyle = 'rgba(48,34,22,0.45)';
  ctx.fillRect(-38, -12, 76, 6);
  ctx.fillRect(-29, 2, 58, 3);
  ctx.fillRect(-22, 11, 44, 3);
  ctx.restore();

  // The hole's edge shades the inside all round, most at the top.
  const rim = ctx.createRadialGradient(MID, MID * 1.08, MID * 0.45, MID, MID, MID);
  rim.addColorStop(0, 'rgba(4,3,2,0)');
  rim.addColorStop(0.75, 'rgba(4,3,2,0.7)');
  rim.addColorStop(1, 'rgba(4,3,2,1)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, SIZE, SIZE);
  return canvasTexture(canvas);
}

/** Tortoiseshell celluloid: amber flecks clouded through dark brown. */
export function tortoiseTexture(): Texture {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  ctx.fillStyle = '#3a1a0c';
  ctx.fillRect(0, 0, size, size);
  const rng = createRng(77);
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 6 + rng() * 22;
    const blot = ctx.createRadialGradient(x, y, 0, x, y, r);
    const amber = rng() < 0.6;
    blot.addColorStop(0, amber ? 'rgba(178,92,34,0.65)' : 'rgba(10,4,2,0.6)');
    blot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = blot;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.4 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(canvas, { repeat: [12, 12] });
}

/**
 * Bookmatched quarter-sawn spruce for the top, for uvs in metres (as
 * ExtrudeGeometry gives its caps). One tile is 0.5 m across and mirrored
 * about its edge, so the joint runs down the guitar's centre line: fine
 * latewood lines close together at the joint, opening out towards the
 * edges, with a faint wander and a little cross-grain silk.
 */
export function spruceTexture(): Texture {
  const width = 1024;
  const height = 256;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 0, width, height);
  const rng = createRng(19);
  // Pixels per metre along u (the tile is 0.5 m wide).
  const ppm = width / 0.5;
  // Broad, soft streaks of slightly lighter and darker wood.
  for (let x = 0; x < width / 2; x += 6) {
    const shade = rng() - 0.5;
    ctx.fillStyle =
      shade > 0 ? `rgba(226,170,104,${shade * 0.18})` : `rgba(150,96,46,${-shade * 0.18})`;
    for (const at of [x, width - x - 6]) ctx.fillRect(at, 0, 6, height);
  }
  // Latewood lines out from the joint, spacing growing from 1.1 to 2.2 mm.
  ctx.lineWidth = 1;
  for (let d = 0.0006; d < 0.25;) {
    const spacing = 0.0011 + 0.0011 * Math.min(1, d / 0.19) + (rng() - 0.5) * 0.0004;
    d += spacing;
    const alpha = 0.16 + rng() * 0.2;
    ctx.strokeStyle = `rgba(122,70,30,${alpha})`;
    const wander = rng() * Math.PI * 2;
    for (const side of [1, -1]) {
      ctx.beginPath();
      for (let y = 0; y <= height; y += 16) {
        // Wander repeats over the tile's height, so it tiles in v too.
        const x = d * ppm + Math.sin((y / height) * Math.PI * 2 + wander) * 0.8;
        const px = side > 0 ? x : width - x;
        if (y === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }
  }
  // Silk: faint pale flecks across the grain, as quartered spruce shows.
  for (let i = 0; i < 260; i++) {
    const x = rng() * (width / 2);
    const y = rng() * height;
    const w = 6 + rng() * 14;
    ctx.fillStyle = `rgba(240,200,140,${0.05 + rng() * 0.06})`;
    for (const at of [x, width - x - w]) ctx.fillRect(at, y, w, 1);
  }
  return canvasTexture(canvas, { repeat: [2, 2] });
}
