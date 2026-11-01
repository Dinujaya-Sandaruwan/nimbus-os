import { type Texture } from 'three';

import { MONITOR } from '@/intro/shared/layout';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

/**
 * What the panel shows the moment the PC posts: the firmware splash. An IPS
 * panel showing black still glows a little, brighter in the corners where the
 * backlight bleeds, so the background is never pure black. In the middle sits
 * the maker's mark with a spinner under it, and the setup prompt sits in the
 * bottom corner, small, as on a real UEFI screen.
 */
export function screenSplashTexture(): Texture {
  const width = 1024;
  const height = Math.round((width * MONITOR.screenHeight) / MONITOR.screenWidth);
  const { canvas, ctx } = createCanvas(width, height);

  ctx.fillStyle = 'rgb(9,10,13)';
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

  // The maker's mark, in the same letter-spaced caps as the loader.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgb(214,218,226)';
  ctx.font = '600 46px "Inter Variable", sans-serif';
  ctx.letterSpacing = '14px';
  ctx.fillText('NIMBUS', width / 2 + 7, height * 0.44);

  // A ring of dots, the brightest at the head, as firmware spinners draw.
  const dots = 10;
  for (let i = 0; i < dots; i++) {
    const angle = (i / dots) * Math.PI * 2 - Math.PI / 2;
    const r = 15;
    ctx.fillStyle = `rgba(214,218,226,${0.15 + (i / dots) * 0.85})`;
    ctx.beginPath();
    ctx.arc(
      width / 2 + Math.cos(angle) * r,
      height * 0.66 + Math.sin(angle) * r,
      2.6,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  ctx.textAlign = 'left';
  ctx.letterSpacing = '0px';
  ctx.fillStyle = 'rgb(140,145,155)';
  ctx.font = '400 15px "Inter Variable", sans-serif';
  ctx.fillText('Press DEL to enter Setup', 34, height - 30);
  return canvasTexture(canvas);
}
