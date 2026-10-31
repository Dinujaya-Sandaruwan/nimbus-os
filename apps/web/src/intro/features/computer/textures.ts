import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/**
 * Motherboard, seen through the side glass: matte black PCB, faint traces,
 * silkscreen, slots and a chipset cover. Real heatsinks are separate meshes.
 * The canvas maps to the board with u = depth (back to front), v = height.
 */
export function motherboardTexture(): Texture {
  const width = 400;
  const height = 500;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(77);
  ctx.fillStyle = '#101216';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(70, 80, 95, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 120; i++) {
    let x = rng() * width;
    let y = rng() * height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 3; s++) {
      if (rng() > 0.5) x += (rng() - 0.5) * 120;
      else y += (rng() - 0.5) * 120;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // CPU socket area (hidden by the pump, but its edge shows).
  ctx.fillStyle = '#1d2026';
  ctx.fillRect(150, 90, 110, 110);
  // RAM slots.
  ctx.fillStyle = '#0a0b0d';
  for (let i = 0; i < 4; i++) ctx.fillRect(292 + i * 16, 60, 8, 220);
  // PCIe slots.
  ctx.fillStyle = '#23262c';
  ctx.fillRect(40, 300, 300, 10);
  ctx.fillRect(40, 380, 300, 8);
  // Chipset cover with a logo.
  ctx.fillStyle = '#1a1c21';
  ctx.fillRect(250, 400, 120, 80);
  ctx.strokeStyle = '#3a3f48';
  ctx.lineWidth = 2;
  ctx.strokeRect(252, 402, 116, 76);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '700 17px "Inter Variable", sans-serif';
  ctx.fillText('NIMBUS', 272, 446);
  // Silkscreen labels.
  ctx.fillStyle = 'rgba(200, 205, 215, 0.55)';
  ctx.font = '500 9px "JetBrains Mono Variable", monospace';
  ctx.fillText('DIMM_A1  A2  B1  B2', 282, 294);
  ctx.fillText('PCIEX16_1', 44, 296);
  ctx.fillText('M.2_1', 60, 360);
  // M.2 drive with a heatsink stripe.
  ctx.fillStyle = '#2b2f37';
  ctx.fillRect(60, 330, 170, 22);
  ctx.fillStyle = '#4b5261';
  for (let x = 66; x < 226; x += 8) ctx.fillRect(x, 332, 3, 18);
  return canvasTexture(canvas);
}

/** GPU backplate / shroud side with a light bar cut-out and a model name. */
export function gpuTexture(): Texture {
  const width = 512;
  const height = 128;
  const { canvas, ctx } = createCanvas(width, height);
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#2a2d33');
  gradient.addColorStop(1, '#15171b');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#0c0d10';
  ctx.beginPath();
  ctx.moveTo(0, 88);
  ctx.lineTo(300, 88);
  ctx.lineTo(330, 110);
  ctx.lineTo(width, 110);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.fill();
  ctx.fillStyle = '#c9ced8';
  ctx.font = '800 30px "Inter Variable", sans-serif';
  ctx.fillText('HYPERION', 40, 56);
  ctx.fillStyle = '#7b8494';
  ctx.font = '600 16px "Inter Variable", sans-serif';
  ctx.fillText('X90 · 24GB', 216, 56);
  return canvasTexture(canvas);
}
