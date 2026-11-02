import { type Texture } from 'three';

import { MONITOR } from '@/intro/shared/layout';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

/**
 * The Nimbus mark, in a 64 by 64 box. The intro imports nothing from the OS, so
 * this is a copy of the shapes in `components/brand/NimbusLogo.tsx`.
 */
const CLOUD_CIRCLES = [
  [21, 38, 12],
  [35.5, 28, 16.5],
  [48.5, 39.5, 10],
] as const;
const CLOUD_BASE = { x: 9, y: 37, width: 49.5, height: 18, radius: 9 };
const SPARKLE =
  'M52 6.5c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z';

/**
 * Sizes on the 1024-wide panel, in the boot screen's proportions (a 92-pixel
 * mark, 62 pixels above a 220 by 5 bar), so a curtain of it lies exactly over this.
 */
const PANEL_WIDTH = 1024;
const MARK_SIZE = 56;
const BOOT_MARK_SIZE = 92;
const BAR_WIDTH = (220 * MARK_SIZE) / BOOT_MARK_SIZE;
const BAR_HEIGHT = (5 * MARK_SIZE) / BOOT_MARK_SIZE;
const BAR_GAP = (62 * MARK_SIZE) / BOOT_MARK_SIZE;
const STACK_HEIGHT = 0.46;
const BAR_START = 0.06;

/**
 * Where the splash's mark and bar land on the page with the panel centred in
 * view, `pixelsPerMetre` being its scale there: how far above the page's middle,
 * in pixels, and how big as a share of the boot screen's.
 */
export function splashMarkOnPage(pixelsPerMetre: number): { above: number; scale: number } {
  const panelPixels = (MONITOR.screenWidth * pixelsPerMetre) / PANEL_WIDTH;
  return {
    above: (0.5 - STACK_HEIGHT) * MONITOR.screenHeight * pixelsPerMetre,
    scale: (MARK_SIZE * panelPixels) / BOOT_MARK_SIZE,
  };
}

/**
 * What the panel shows the moment the PC posts: the firmware splash. An IPS
 * panel showing black still glows a little, brighter in the corners where the
 * backlight bleeds, so the background is never pure black. In the middle sit
 * the mark and an empty progress bar, the same as the boot screen the page fades
 * to, so the two read as one boot. The setup prompt sits in the bottom corner,
 * small, as on a real UEFI screen.
 */
export function screenSplashTexture(): Texture {
  const width = PANEL_WIDTH;
  const height = Math.round((width * MONITOR.screenHeight) / MONITOR.screenWidth);
  const { canvas, ctx } = createCanvas(width, height);

  ctx.fillStyle = 'rgb(15,17,22)';
  ctx.fillRect(0, 0, width, height);
  // Backlight bleed: soft blooms in from the corners.
  for (const [cx, cy] of [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ] as const) {
    const bleed = ctx.createRadialGradient(cx, cy, 0, cx, cy, width * 0.28);
    bleed.addColorStop(0, 'rgba(36,40,50,0.55)');
    bleed.addColorStop(1, 'rgba(36,40,50,0)');
    ctx.fillStyle = bleed;
    ctx.fillRect(0, 0, width, height);
  }

  // The mark and the bar, centred together a little above the middle like the boot screen's.
  const stack = MARK_SIZE + BAR_GAP + BAR_HEIGHT;
  const top = height * STACK_HEIGHT - stack / 2;
  const scale = MARK_SIZE / 64;
  ctx.save();
  ctx.translate(width / 2 - MARK_SIZE / 2, top);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgb(236,239,246)';
  ctx.beginPath();
  for (const [cx, cy, r] of CLOUD_CIRCLES) {
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.roundRect(CLOUD_BASE.x, CLOUD_BASE.y, CLOUD_BASE.width, CLOUD_BASE.height, CLOUD_BASE.radius);
  ctx.fill();
  ctx.fill(new Path2D(SPARKLE));
  ctx.restore();

  const barX = width / 2 - BAR_WIDTH / 2;
  const barY = top + MARK_SIZE + BAR_GAP;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, BAR_WIDTH, BAR_HEIGHT, BAR_HEIGHT / 2);
  ctx.fill();
  ctx.fillStyle = 'rgb(236,239,246)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, BAR_WIDTH * BAR_START, BAR_HEIGHT, BAR_HEIGHT / 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgb(140,145,155)';
  ctx.font = '400 15px "Inter Variable", sans-serif';
  ctx.fillText('Press DEL to enter Setup', 34, height - 30);
  return canvasTexture(canvas);
}
