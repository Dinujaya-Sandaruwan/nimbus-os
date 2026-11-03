import { DoubleSide, Group, MeshBasicMaterial, MeshStandardMaterial, type Texture } from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

import crestUrl from './art/uoc-crest.png';
import { card } from './parts';
import { LOGO_GRID, LOGO_PATHS } from './stickerLogos';

const SANS = '"Inter Variable", sans-serif';
/** Flat on the cork, below anything pinned over it. */
const STICKER_Z = ROOM.backZ + 0.0295;
const MAROON = '#7a1420';
/** A logo-shaped sticker's canvas, and the margin its die cut grows into. */
const LOGO_CUT = 400;
const LOGO_INSET = 44;
const SHADOW_SIZE = 64;
const SHADOW_PAD = 6;

type LogoName = keyof typeof LOGO_PATHS;

export type StickerId =
  | 'github'
  | 'postman'
  | 'react'
  | 'neovim'
  | 'microsoft'
  | 'typescript'
  | 'git'
  | 'npm'
  | 'uoc'
  | 'python'
  | 'linux'
  | 'docker'
  | 'node'
  | 'figma'
  | 'javascript'
  | 'stackoverflow'
  | 'machine';

interface Placement {
  id: StickerId;
  /** Size in metres. */
  width: number;
  height: number;
  /** Centre, as an offset from the board's right edge and centre. */
  x: number;
  y: number;
  tilt: number;
}

/** Where each sticker sits, in the gaps the pinned sheets and sticky notes leave. */
export const STICKERS: readonly Placement[] = [
  { id: 'github', width: 0.11, height: 0.044, x: -0.225, y: 0.208, tilt: -0.08 },
  { id: 'postman', width: 0.066, height: 0.066, x: -0.136, y: 0.21, tilt: 0.14 },
  { id: 'react', width: 0.078, height: 0.09, x: -0.238, y: 0.12, tilt: 0.08 },
  { id: 'neovim', width: 0.073, height: 0.084, x: -0.15, y: 0.12, tilt: -0.1 },
  { id: 'microsoft', width: 0.115, height: 0.053, x: -0.222, y: 0.042, tilt: -0.05 },
  { id: 'typescript', width: 0.052, height: 0.052, x: -0.125, y: 0.04, tilt: 0.1 },
  { id: 'git', width: 0.066, height: 0.066, x: -0.055, y: 0.058, tilt: 0.12 },
  { id: 'npm', width: 0.074, height: 0.039, x: -0.083, y: -0.03, tilt: -0.09 },
  { id: 'uoc', width: 0.09, height: 0.11, x: -0.183, y: -0.07, tilt: 0.05 },
  { id: 'python', width: 0.068, height: 0.068, x: -0.205, y: -0.165, tilt: -0.1 },
  { id: 'linux', width: 0.066, height: 0.066, x: -0.133, y: -0.165, tilt: 0.09 },
  { id: 'docker', width: 0.076, height: 0.076, x: -0.05, y: -0.21, tilt: -0.12 },
  { id: 'node', width: 0.068, height: 0.078, x: -0.05, y: -0.305, tilt: 0.07 },
  { id: 'figma', width: 0.06, height: 0.0667, x: -0.3, y: -0.165, tilt: 0.12 },
  { id: 'javascript', width: 0.05, height: 0.05, x: -0.31, y: -0.28, tilt: -0.1 },
  { id: 'stackoverflow', width: 0.062, height: 0.062, x: -0.13, y: -0.385, tilt: 0.1 },
  { id: 'machine', width: 0.14, height: 0.054, x: -0.255, y: -0.385, tilt: -0.04 },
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

/** Runs `draw` with the logo grid mapped onto a `size` square at (x, y). */
function onLogoGrid(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  draw: () => void,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / LOGO_GRID, size / LOGO_GRID);
  draw();
  ctx.restore();
}

function drawLogo(
  ctx: CanvasRenderingContext2D,
  name: LogoName,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  onLogoGrid(ctx, x, y, size, () => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(LOGO_PATHS[name]));
  });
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

/** A rounded die-cut rectangle, ready to be drawn on. */
function rectSticker(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  { fill = '#ffffff', corner = 26 } = {},
) {
  const { canvas, ctx } = createCanvas(width, height);
  const outline = new Path2D();
  outline.roundRect(3, 3, width - 6, height - 6, corner);
  ctx.fillStyle = fill;
  ctx.fill(outline);
  draw(ctx);
  sheen(ctx, outline, width, height);
  return canvasTexture(canvas);
}

/** The six-sided sticker conference tables are covered in, point up. */
function hexPath(width: number, height: number, inset: number): Path2D {
  const c = width / 2;
  const r = height / 2 - inset;
  const dx = r * Math.cos(Math.PI / 6);
  const path = new Path2D();
  path.moveTo(c, height / 2 - r);
  path.lineTo(c + dx, height / 2 - r / 2);
  path.lineTo(c + dx, height / 2 + r / 2);
  path.lineTo(c, height / 2 + r);
  path.lineTo(c - dx, height / 2 + r / 2);
  path.lineTo(c - dx, height / 2 - r / 2);
  path.closePath();
  return path;
}

function hexSticker(name: LogoName, label: string, fill: string, ring: string, logo: string) {
  const height = 460;
  const width = 400;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = ring;
  const outline = hexPath(width, height, 3);
  ctx.fill(outline);
  ctx.fillStyle = fill;
  ctx.fill(hexPath(width, height, 21));
  const mark = 180;
  drawLogo(ctx, name, (width - mark) / 2, 106, mark, logo);
  caption(ctx, label, width / 2, 346, `700 44px ${SANS}`, '#ffffff');
  sheen(ctx, outline, width, height);
  return canvasTexture(canvas);
}

/**
 * Grows whatever is on the canvas into a white margin that follows its outline,
 * the way a die cutter does, and closes any hole in the middle.
 */
function dieCut(
  width: number,
  height: number,
  outline: (ctx: CanvasRenderingContext2D) => void,
  art: (ctx: CanvasRenderingContext2D) => void,
) {
  const { canvas, ctx } = createCanvas(width, height);
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  outline(ctx);
  fillHoles(ctx, width, height);
  art(ctx);
  return canvasTexture(canvas);
}

/** Paints white wherever the outside of the sticker can't reach. */
function fillHoles(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const image = ctx.getImageData(0, 0, width, height);
  const { data } = image;
  const outside = new Uint8Array(width * height);
  const stack: number[] = [];
  const visit = (at: number) => {
    if (!outside[at] && (data[at * 4 + 3] ?? 0) < 128) {
      outside[at] = 1;
      stack.push(at);
    }
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit(width * (height - 1) + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
    const x = at % width;
    if (x > 0) visit(at - 1);
    if (x < width - 1) visit(at + 1);
    if (at >= width) visit(at - width);
    if (at < width * (height - 1)) visit(at + width);
  }
  outside.forEach((isOutside, at) => {
    if (isOutside || (data[at * 4 + 3] ?? 0) === 255) return;
    data.set([255, 255, 255, 255], at * 4);
  });
  ctx.putImageData(image, 0, 0);
}

/** One logo, cut out around its own shape with a white margin. */
function logoCut(name: LogoName, paint: string | ((ctx: CanvasRenderingContext2D) => void)) {
  const size = LOGO_CUT - LOGO_INSET * 2;
  const path = new Path2D(LOGO_PATHS[name]);
  return dieCut(
    LOGO_CUT,
    LOGO_CUT,
    (ctx) =>
      onLogoGrid(ctx, LOGO_INSET, LOGO_INSET, size, () => {
        ctx.lineWidth = (LOGO_INSET * 1.3 * LOGO_GRID) / size;
        ctx.stroke(path);
        ctx.fill(path);
      }),
    (ctx) => {
      if (typeof paint === 'string') drawLogo(ctx, name, LOGO_INSET, LOGO_INSET, size, paint);
      else onLogoGrid(ctx, LOGO_INSET, LOGO_INSET, size, () => paint(ctx));
    },
  );
}

/**
 * An SVG path's separate shapes, each drawable alone: a relative `m` only means
 * something after the shape before it, so each start is made absolute.
 */
export function subpaths(path: string): string[] {
  let x = 0;
  let y = 0;
  return path.split(/(?=[Mm])/).map((part) => {
    const start = /^([Mm])(-?\d*\.?\d+)[ ,]?(-?\d*\.?\d+)/.exec(part);
    if (!start) return part;
    const relative = start[1] === 'm';
    x = Number(start[2]) + (relative ? x : 0);
    y = Number(start[3]) + (relative ? y : 0);
    return `M${x.toFixed(3)} ${y.toFixed(3)}${part.slice(start[0].length)}`;
  });
}

/** Python's two snakes in their two colours. Each is an outline and an eye. */
function pythonTexture(): Texture {
  const [head = '', eye = '', tail = '', tailEye = ''] = subpaths(LOGO_PATHS.python);
  return logoCut('python', (ctx) => {
    ctx.fillStyle = '#3776ab';
    ctx.fill(new Path2D(head + eye));
    ctx.fillStyle = '#ffd43b';
    ctx.fill(new Path2D(tail + tailEye));
  });
}

/** Figma's five shapes in their five colours, on a three-by-two grid. */
function figmaTexture(): Texture {
  const r = 55;
  const left = 70;
  const top = 35;
  const d = r * 2;
  const shapes: { color: string; x: number; y: number; corners: number | number[] }[] = [
    { color: '#f24e1e', x: left, y: top, corners: [r, 0, 0, r] },
    { color: '#ff7262', x: left + d, y: top, corners: [0, r, r, 0] },
    { color: '#a259ff', x: left, y: top + d, corners: [r, 0, 0, r] },
    { color: '#1abcfe', x: left + d, y: top + d, corners: r },
    { color: '#0acf83', x: left, y: top + d * 2, corners: [r, 0, r, r] },
  ];
  const trace = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    corners: number | number[],
  ) => {
    ctx.beginPath();
    ctx.roundRect(x, y, d, d, corners);
  };
  return dieCut(
    360,
    400,
    (ctx) => {
      ctx.lineWidth = 40;
      for (const { x, y, corners } of shapes) {
        trace(ctx, x, y, corners);
        ctx.stroke();
        ctx.fill();
      }
    },
    (ctx) => {
      for (const { color, x, y, corners } of shapes) {
        ctx.fillStyle = color;
        trace(ctx, x, y, corners);
        ctx.fill();
      }
    },
  );
}

/** A square logo with its letters cut out of the colour, over `ink`. */
function squareLogo(name: LogoName, color: string, ink: string): Texture {
  return rectSticker(
    300,
    300,
    (ctx) => {
      ctx.fillStyle = ink;
      ctx.fillRect(24, 24, 252, 252);
      drawLogo(ctx, name, 24, 24, 252, color);
    },
    { corner: 22 },
  );
}

function githubTexture(): Texture {
  return rectSticker(
    600,
    240,
    (ctx) => {
      drawLogo(ctx, 'github', 42, 48, 144, '#ffffff');
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 92px ${SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('GitHub', 210, 126);
    },
    { fill: '#181717', corner: 117 },
  );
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
  return rectSticker(
    510,
    270,
    (ctx) => {
      caption(ctx, 'npm', 255, 180, `800 150px ${SANS}`, '#ffffff');
    },
    { fill: '#cb3837', corner: 16 },
  );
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

/** The old joke, on a yellow bumper sticker. */
function machineTexture(): Texture {
  return rectSticker(
    700,
    270,
    (ctx) => {
      caption(ctx, 'IT WORKS ON', 350, 118, `800 72px ${SANS}`, '#16181d');
      caption(ctx, 'MY MACHINE', 350, 202, `800 72px ${SANS}`, '#16181d');
    },
    { fill: '#ffd60a', corner: 135 },
  );
}

function textureFor(id: StickerId): Texture {
  switch (id) {
    case 'github':
      return githubTexture();
    case 'postman':
      return logoCut('postman', '#ff6c37');
    case 'react':
      return hexSticker('react', 'React', '#20232a', '#61dafb', '#61dafb');
    case 'neovim':
      return hexSticker('neovim', 'Neovim', '#14251a', '#57a143', '#7bd35f');
    case 'node':
      return hexSticker('nodedotjs', 'Node', '#2b3a2a', '#5fa04e', '#8bd477');
    case 'microsoft':
      return microsoftTexture();
    case 'typescript':
      return squareLogo('typescript', '#3178c6', '#ffffff');
    case 'javascript':
      return squareLogo('javascript', '#f7df1e', '#16181d');
    case 'git':
      return logoCut('git', '#f05032');
    case 'npm':
      return npmTexture();
    case 'uoc':
      return universityTexture();
    case 'python':
      return pythonTexture();
    case 'linux':
      return logoCut('linux', '#16181d');
    case 'docker':
      return logoCut('docker', '#2496ed');
    case 'figma':
      return figmaTexture();
    case 'stackoverflow':
      return logoCut('stackoverflow', '#f48024');
    case 'machine':
      return machineTexture();
  }
}

/**
 * A sticker's own outline in black, small enough that stretching it softens the
 * edge, so that the shadow on the cork follows a die cut instead of a rectangle.
 */
function shadowTexture(sticker: Texture): Texture {
  const inner = SHADOW_SIZE - SHADOW_PAD * 2;
  const { canvas, ctx } = createCanvas(SHADOW_SIZE);
  ctx.drawImage(sticker.image as CanvasImageSource, SHADOW_PAD, SHADOW_PAD, inner, inner);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, SHADOW_SIZE, SHADOW_SIZE);
  return canvasTexture(canvas);
}

/** The laptop-lid stickers stuck straight onto the cork: tools, and the university. */
export function buildStickers(): Group {
  const group = new Group();
  group.name = 'stickers';
  const right = CORKBOARD.x + CORKBOARD.width / 2;
  const flat = { bow: 0, curl: 0 };
  const shadowScale = SHADOW_SIZE / (SHADOW_SIZE - SHADOW_PAD * 2);
  STICKERS.forEach((sticker, index) => {
    const map = textureFor(sticker.id);
    const material = new MeshStandardMaterial({
      map,
      roughness: 0.72,
      envMapIntensity: 0.45,
      side: DoubleSide,
      alphaTest: 0.5,
    });
    const sheet = card(sticker.width, sticker.height, material, flat);
    sheet.position.set(right + sticker.x, CORKBOARD.y + sticker.y, STICKER_Z + index * 0.0001);
    sheet.rotation.z = sticker.tilt;
    group.add(sheet);
    const shadow = card(
      sticker.width * shadowScale,
      sticker.height * shadowScale,
      new MeshBasicMaterial({
        map: shadowTexture(map),
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
      flat,
    );
    shadow.position.copy(sheet.position).setZ(ROOM.backZ + 0.0285);
    shadow.position.y -= 0.002;
    shadow.rotation.z = sticker.tilt;
    group.add(shadow);
  });
  return group;
}
