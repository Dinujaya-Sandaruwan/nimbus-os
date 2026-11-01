import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

import { BOARD, GPU, SOCKET } from './towerSpec';

const WIDTH = 1024;
/** Pixels per metre: the canvas covers the board at the same scale both ways. */
const PX = WIDTH / (BOARD.front - BOARD.back);
const HEIGHT = Math.round((BOARD.top - BOARD.bottom) * PX);

/** Board depth (z) to canvas x. */
const cx = (z: number) => (z - BOARD.back) * PX;
/** Board height (y) to canvas y. */
const cy = (y: number) => (BOARD.top - y) * PX;

type Ctx = CanvasRenderingContext2D;

/** Silkscreen: thin off-white outlines and labels, slightly worn. */
const SILK = 'rgba(206, 210, 216, 0.62)';

function label(ctx: Ctx, text: string, z: number, y: number, size = 9, rotate = false): void {
  ctx.save();
  ctx.translate(cx(z), cy(y));
  if (rotate) ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = SILK;
  ctx.font = `600 ${size}px "JetBrains Mono Variable", monospace`;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function outline(ctx: Ctx, z0: number, y0: number, z1: number, y1: number): void {
  ctx.strokeStyle = SILK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cx(z0), cy(y1), (z1 - z0) * PX, (y1 - y0) * PX);
}

/** Groups of parallel traces that jog at 45 degrees, like a memory bus. */
function bus(
  ctx: Ctx,
  rng: () => number,
  from: [number, number],
  to: [number, number],
  count: number,
): void {
  const [x0, y0] = [cx(from[0]), cy(from[1])];
  const [x1, y1] = [cx(to[0]), cy(to[1])];
  ctx.strokeStyle = 'rgba(46, 54, 64, 0.85)';
  ctx.lineWidth = 1;
  for (let i = 0; i < count; i++) {
    const o = (i - count / 2) * 3.2;
    const bend = Math.min(Math.abs(x1 - x0), Math.abs(y1 - y0)) * (0.3 + rng() * 0.1);
    ctx.beginPath();
    ctx.moveTo(x0, y0 + o);
    ctx.lineTo(x0 + (x1 - x0) * 0.35, y0 + o);
    ctx.lineTo(
      x0 + (x1 - x0) * 0.35 + Math.sign(x1 - x0) * bend,
      y0 + o + Math.sign(y1 - y0) * bend,
    );
    ctx.lineTo(x1, y1 + o);
    ctx.stroke();
  }
}

/** Tiny surface-mount parts scattered over an area: resistors, caps, a few ICs. */
function smd(
  ctx: Ctx,
  rng: () => number,
  z0: number,
  y0: number,
  z1: number,
  y1: number,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const x = cx(z0 + rng() * (z1 - z0));
    const y = cy(y0 + rng() * (y1 - y0));
    const roll = rng();
    if (roll < 0.06) {
      // A small QFN chip with a dot.
      ctx.fillStyle = '#1b1d21';
      ctx.fillRect(x, y, 14, 14);
      ctx.fillStyle = '#3a3e45';
      ctx.fillRect(x + 2, y + 2, 2, 2);
      continue;
    }
    const vertical = rng() > 0.5;
    const w = vertical ? 2.2 : 4.4;
    const h = vertical ? 4.4 : 2.2;
    ctx.fillStyle = roll < 0.5 ? '#585c63' : roll < 0.8 ? '#43392f' : '#74695a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1a1b1e';
    if (vertical) ctx.fillRect(x, y + 1.4, w, 1.6);
    else ctx.fillRect(x + 1.4, y, 1.6, h);
  }
}

/** A plated mounting hole: a tinned ring round the screw. */
function mountingHole(ctx: Ctx, z: number, y: number): void {
  ctx.fillStyle = '#9ea2a8';
  ctx.beginPath();
  ctx.arc(cx(z), cy(y), 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16181b';
  ctx.beginPath();
  ctx.arc(cx(z), cy(y), 13, 0, Math.PI * 2);
  ctx.fill();
}

/** Where the screws holding the board go, as (depth, height) on the board. */
export const BOARD_HOLES: [number, number][] = [
  [BOARD.back + 0.0065, BOARD.top - 0.01],
  [BOARD.back + 0.163, BOARD.top - 0.01],
  [BOARD.front - 0.008, BOARD.top - 0.01],
  [BOARD.back + 0.0065, BOARD.top - 0.165],
  [BOARD.back + 0.163, BOARD.top - 0.165],
  [BOARD.front - 0.008, BOARD.top - 0.165],
  [BOARD.back + 0.0065, BOARD.bottom + 0.012],
  [BOARD.back + 0.163, BOARD.bottom + 0.012],
  [BOARD.front - 0.008, BOARD.bottom + 0.012],
];

/**
 * The motherboard PCB, seen through the side glass: matte black solder mask,
 * buses of traces, scattered surface-mount parts, silkscreen outlines and
 * labels, plated mounting holes and the socket. Raised parts (heatsinks,
 * slots, connectors) are real meshes over it. u runs back to front, v up.
 */
export function motherboardTexture(): Texture {
  const { canvas, ctx } = createCanvas(WIDTH, HEIGHT);
  const rng = createRng(77);
  ctx.fillStyle = '#0e1013';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // Faint mottling in the mask, where it pools over copper pours.
  for (let i = 0; i < 260; i++) {
    const x = rng() * WIDTH;
    const y = rng() * HEIGHT;
    const r = 20 + rng() * 70;
    const shade = rng() > 0.5 ? 'rgba(30, 34, 40, 0.18)' : 'rgba(4, 5, 6, 0.2)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Short random traces everywhere, then the buses.
  ctx.strokeStyle = 'rgba(38, 45, 54, 0.7)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 520; i++) {
    let x = rng() * WIDTH;
    let y = rng() * HEIGHT;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 3; s++) {
      const step = 10 + rng() * 60;
      const dir = Math.floor(rng() * 4);
      if (dir === 0) x += step;
      else if (dir === 1) y += step;
      else {
        x += step * 0.7 * (dir === 2 ? 1 : -1);
        y += step * 0.7;
      }
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  bus(ctx, rng, [SOCKET.z + 0.03, SOCKET.y + 0.01], [-0.004, SOCKET.y + 0.03], 22);
  bus(ctx, rng, [SOCKET.z + 0.03, SOCKET.y - 0.02], [-0.004, SOCKET.y - 0.035], 22);
  bus(ctx, rng, [SOCKET.z, SOCKET.y - 0.035], [SOCKET.z - 0.02, GPU.pcbY + 0.01], 16);
  // Vias in tidy fields beside the buses and under the VRM, tented so they
  // read as faint dimples in the mask rather than a speckle of bright dots.
  ctx.fillStyle = 'rgba(70, 76, 84, 0.45)';
  for (let f = 0; f < 26; f++) {
    const x0 = rng() * (WIDTH - 60);
    const y0 = rng() * (HEIGHT - 40);
    const cols = 3 + Math.floor(rng() * 8);
    const rows = 1 + Math.floor(rng() * 4);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) ctx.fillRect(x0 + c * 6, y0 + r * 6, 1.4, 1.4);
    }
  }

  smd(ctx, rng, BOARD.back + 0.04, SOCKET.y - 0.06, BOARD.back + 0.2, SOCKET.y + 0.08, 420);
  smd(ctx, rng, BOARD.back + 0.02, BOARD.bottom + 0.005, BOARD.front - 0.02, GPU.pcbY - 0.01, 380);
  smd(ctx, rng, BOARD.back + 0.03, GPU.pcbY + 0.01, BOARD.front - 0.04, GPU.pcbY + 0.06, 220);

  // CPU socket: the loading frame and lever, mostly under the pump.
  const sx = cx(SOCKET.z - 0.0225);
  const sy = cy(SOCKET.y + 0.0225);
  ctx.fillStyle = '#2b2e33';
  ctx.fillRect(sx - 18, sy - 18, 0.045 * PX + 36, 0.045 * PX + 36);
  ctx.fillStyle = '#8f949b';
  ctx.fillRect(sx, sy, 0.045 * PX, 0.045 * PX);
  ctx.fillStyle = '#5b5f66';
  ctx.fillRect(sx + 14, sy + 14, 0.045 * PX - 28, 0.045 * PX - 28);
  outline(ctx, SOCKET.z - 0.032, SOCKET.y - 0.032, SOCKET.z + 0.032, SOCKET.y + 0.032);
  label(ctx, 'LGA1851', SOCKET.z - 0.03, SOCKET.y - 0.037, 10);

  // Footprints and labels.
  outline(ctx, -0.04, 0.296, 0.0, 0.434);
  label(ctx, 'DDR5_A1  A2  B1  B2', -0.045, 0.29, 9);
  label(ctx, 'PCIEX16_1', BOARD.back + 0.06, GPU.pcbY + 0.0085, 10);
  label(ctx, 'M.2_1 (SOCKET 3)', BOARD.back + 0.072, 0.276, 9);
  label(ctx, 'PCIEX16_2', BOARD.back + 0.06, 0.181, 9);
  label(ctx, 'ATX12V', -0.153, BOARD.top - 0.006, 9);
  label(ctx, 'CPU_FAN', -0.03, BOARD.top - 0.006, 9);
  label(ctx, 'AIO_PUMP', -0.004, BOARD.top - 0.006, 9);
  label(ctx, 'EZ_FLASH', BOARD.front - 0.03, 0.288, 8, true);
  label(ctx, 'ATX_PWR', BOARD.front - 0.008, 0.372, 9, true);
  label(ctx, 'U32G2_C', BOARD.front - 0.01, 0.262, 8, true);
  label(ctx, 'SATA6G_1234', -0.03, 0.198, 9);
  label(ctx, 'F_PANEL', -0.03, BOARD.bottom + 0.004, 9);
  label(ctx, 'USB_E12', -0.088, BOARD.bottom + 0.004, 9);
  label(ctx, 'CHA_FAN2', -0.13, BOARD.bottom + 0.004, 9);
  label(ctx, 'HD_AUDIO', BOARD.back + 0.01, BOARD.bottom + 0.004, 9);
  label(ctx, 'BIOS_FLBK', -0.07, 0.22, 8);
  for (let i = 0; i < 4; i++) label(ctx, `C${4120 + i * 7}`, -0.055, 0.32 + i * 0.022, 7);

  // Model name, printed in the lower corner.
  ctx.fillStyle = 'rgba(214, 218, 224, 0.72)';
  ctx.font = '700 22px "Inter Variable", sans-serif';
  ctx.fillText('NIMBUS FORGE Z890', cx(BOARD.back + 0.03), cy(0.225));
  ctx.font = '500 11px "Inter Variable", sans-serif';
  ctx.fillText('WIFI 7  ·  DDR5  ·  PCIe 5.0', cx(BOARD.back + 0.03), cy(0.218));

  for (const [z, y] of BOARD_HOLES) mountingHole(ctx, z, y);
  return canvasTexture(canvas);
}
