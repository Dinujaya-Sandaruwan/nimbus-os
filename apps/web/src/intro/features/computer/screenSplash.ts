import { type Texture } from 'three';

import {
  BOOT_LOCKUP_HEIGHT,
  LOCKUP_HEIGHT,
  LOCKUP_PIECES,
  LOCKUP_WIDTH,
} from '@/intro/shared/brandArt';
import { MONITOR } from '@/intro/shared/layout';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

/**
 * Sizes on the 1024-wide panel, in the boot screen's proportions (the lockup
 * 62 pixels above a 220 by 5 bar), so a curtain of it lies exactly over this.
 */
const PANEL_WIDTH = 1024;
const SHARE_OF_BOOT = 56 / 92;
const MARK_SIZE = BOOT_LOCKUP_HEIGHT * SHARE_OF_BOOT;
const BAR_WIDTH = 220 * SHARE_OF_BOOT;
const BAR_HEIGHT = 5 * SHARE_OF_BOOT;
const BAR_GAP = 62 * SHARE_OF_BOOT;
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
    scale: SHARE_OF_BOOT * panelPixels,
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
  const scale = MARK_SIZE / LOCKUP_HEIGHT;
  ctx.save();
  ctx.translate(width / 2 - (LOCKUP_WIDTH * scale) / 2, top);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgb(236,239,246)';
  for (const { x, y, d } of LOCKUP_PIECES) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fill(new Path2D(d), 'evenodd');
    ctx.restore();
  }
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
