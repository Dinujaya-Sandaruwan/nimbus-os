import { DoubleSide, Group, MeshStandardMaterial, type Texture } from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

import crestUrl from './art/uoc-crest.png';
import { card, cardShadow } from './parts';
import { LOGO_GRID, LOGO_PATHS } from './stickerLogos';

const SANS = '"Inter Variable", sans-serif';
/** Flat on the cork, below anything pinned over it. */
const STICKER_Z = ROOM.backZ + 0.0295;
const INK = '#1f2328';
const MAROON = '#7a1420';

export type StickerId = 'github' | 'microsoft' | 'postman' | 'git' | 'npm' | 'uoc' | 'docker';

interface Placement {
  id: StickerId;
  /** Size in metres. */
  width: number;
  height: number;
  /** Centre, as an offset from the board's right edge and centre. */
  x: number;
  y: number;
  tilt: number;
  round: boolean;
}

/** Where each sticker sits, in the gaps the pinned sheets and sticky notes leave. */
export const STICKERS: readonly Placement[] = [
  { id: 'github', width: 0.095, height: 0.095, x: -0.225, y: 0.175, tilt: -0.14, round: true },
  { id: 'postman', width: 0.085, height: 0.085, x: -0.135, y: 0.165, tilt: 0.16, round: true },
  { id: 'microsoft', width: 0.125, height: 0.058, x: -0.205, y: 0.075, tilt: -0.05, round: false },
  { id: 'git', width: 0.075, height: 0.075, x: -0.075, y: 0.045, tilt: 0.1, round: true },
  { id: 'npm', width: 0.085, height: 0.045, x: -0.06, y: -0.035, tilt: -0.09, round: false },
  { id: 'uoc', width: 0.09, height: 0.11, x: -0.16, y: -0.06, tilt: 0.05, round: false },
  { id: 'docker', width: 0.08, height: 0.08, x: -0.045, y: -0.235, tilt: -0.12, round: true },
];

let crest: HTMLImageElement | null = null;

/**
 * Fetches the crest before the room is built, because canvas textures are drawn
 * once. Always resolves: without the crest the sticker says the name instead.
 */
export function loadStickerArt(timeoutMs = 3000): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    const timer = setTimeout(resolve, timeoutMs);
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };
    image.onload = () => {
      crest = image;
      finish();
    };
    image.onerror = finish;
    image.src = crestUrl;
  });
}

function drawLogo(
  ctx: CanvasRenderingContext2D,
  name: keyof typeof LOGO_PATHS,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / LOGO_GRID, size / LOGO_GRID);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(LOGO_PATHS[name]));
  ctx.restore();
}

function caption(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

/** Vinyl catches the light: a faint sheen from the top left, inside the sticker's own shape. */
function sheen(ctx: CanvasRenderingContext2D, shape: Path2D, width: number, height: number) {
  ctx.save();
  ctx.clip(shape);
  const light = ctx.createLinearGradient(0, 0, width, height);
  light.addColorStop(0, 'rgba(255,255,255,0.08)');
  light.addColorStop(0.45, 'rgba(255,255,255,0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** A round die-cut sticker: a white margin, then `fill`, with the logo over its name. */
function roundSticker(
  name: 'github' | 'postman' | 'docker' | 'git',
  label: string,
  fill: string,
  logo: string,
  ink: string,
): Texture {
  const size = 360;
  const { canvas, ctx } = createCanvas(size);
  const c = size / 2;
  const outline = new Path2D();
  outline.arc(c, c, c - 3, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill(outline);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(c, c, c - 15, 0, Math.PI * 2);
  ctx.fill();
  const mark = 172;
  drawLogo(ctx, name, c - mark / 2, 66, mark, logo);
  caption(ctx, label, c, 288, `700 44px ${SANS}`, ink);
  sheen(ctx, outline, size, size);
  return canvasTexture(canvas);
}

/** A rounded die-cut rectangle in white, ready to be drawn on. */
function rectSticker(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const { canvas, ctx } = createCanvas(width, height);
  const outline = new Path2D();
  outline.roundRect(3, 3, width - 6, height - 6, 26);
  ctx.fillStyle = '#ffffff';
  ctx.fill(outline);
  draw(ctx);
  sheen(ctx, outline, width, height);
  return canvasTexture(canvas);
}

function microsoftTexture(): Texture {
  return rectSticker(600, 278, (ctx) => {
    // Four separate squares, as the logo has it.
    const side = 58;
    const gap = 8;
    const left = 44;
    const top = 139 - side - gap / 2;
    ctx.fillStyle = '#f25022';
    ctx.fillRect(left, top, side, side);
    ctx.fillStyle = '#7fba00';
    ctx.fillRect(left + side + gap, top, side, side);
    ctx.fillStyle = '#00a4ef';
    ctx.fillRect(left, top + side + gap, side, side);
    ctx.fillStyle = '#ffb900';
    ctx.fillRect(left + side + gap, top + side + gap, side, side);
    ctx.fillStyle = '#5e5e5e';
    ctx.font = `600 72px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Microsoft', left + side * 2 + gap + 30, 143);
  });
}

function npmTexture(): Texture {
  return rectSticker(510, 270, (ctx) => {
    ctx.fillStyle = '#cb3837';
    ctx.beginPath();
    ctx.roundRect(15, 15, 480, 240, 16);
    ctx.fill();
    drawLogo(ctx, 'npm', 50, 69, 132, '#ffffff');
    caption(ctx, 'npm', 340, 172, `800 112px ${SANS}`, '#ffffff');
  });
}

function universityTexture(): Texture {
  return rectSticker(360, 440, (ctx) => {
    if (crest) {
      const height = 306;
      const width = height * (crest.naturalWidth / crest.naturalHeight);
      ctx.drawImage(crest, (360 - width) / 2, 24, width, height);
      caption(ctx, 'University', 180, 372, `700 36px ${SANS}`, MAROON);
      caption(ctx, 'of Colombo', 180, 414, `700 36px ${SANS}`, MAROON);
    } else {
      caption(ctx, 'University', 180, 196, `700 50px ${SANS}`, MAROON);
      caption(ctx, 'of Colombo', 180, 256, `700 50px ${SANS}`, MAROON);
    }
  });
}

function textureFor(id: StickerId): Texture {
  switch (id) {
    case 'github':
      return roundSticker('github', 'GitHub', '#181717', '#ffffff', '#ffffff');
    case 'postman':
      return roundSticker('postman', 'Postman', '#ffffff', '#ff6c37', INK);
    case 'docker':
      return roundSticker('docker', 'Docker', '#2496ed', '#ffffff', '#ffffff');
    case 'git':
      return roundSticker('git', 'Git', '#ffffff', '#f05032', INK);
    case 'microsoft':
      return microsoftTexture();
    case 'npm':
      return npmTexture();
    case 'uoc':
      return universityTexture();
  }
}

/** The laptop-lid stickers stuck straight onto the cork: tools, and the university. */
export function buildStickers(): Group {
  const group = new Group();
  group.name = 'stickers';
  const right = CORKBOARD.x + CORKBOARD.width / 2;
  STICKERS.forEach((sticker, index) => {
    const material = new MeshStandardMaterial({
      map: textureFor(sticker.id),
      roughness: 0.72,
      envMapIntensity: 0.45,
      side: DoubleSide,
      alphaTest: 0.5,
    });
    const flat = { bow: 0, curl: 0 };
    const sheet = card(sticker.width, sticker.height, material, flat);
    sheet.position.set(right + sticker.x, CORKBOARD.y + sticker.y, STICKER_Z + index * 0.0001);
    sheet.rotation.z = sticker.tilt;
    group.add(sheet);
    const radius = sticker.round ? sticker.width / 2 : 0.005;
    const shadow = cardShadow(sticker.width, sticker.height, 0, radius);
    shadow.position.add(sheet.position).setZ(ROOM.backZ + 0.0285);
    shadow.rotation.z = sticker.tilt;
    group.add(shadow);
  });
  return group;
}
