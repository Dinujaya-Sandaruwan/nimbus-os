import {
  CylinderGeometry,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** Half-sizes of the shell in metres: 124 x 64 mm, 36 mm tall at the hump. */
const HALF = { length: 0.062, width: 0.032, height: 0.031, base: 0.005 };

/** How much of the full height the top reaches at a point `front` (-1 back, 1 tip) along it. */
function rise(front: number) {
  const hump = (front + 0.25) / 1.25;
  return 1 - 0.6 * hump * hump;
}

/** Half-width at `front`: narrower at the buttons, with a gentle waist for the grip. */
function halfWidth(front: number) {
  const waist = 0.05 * Math.exp(-(((front + 0.1) / 0.4) ** 2));
  return HALF.width * (1 - 0.13 * front - waist);
}

/**
 * Shell: a sphere pulled into a mouse, fuller at the sides than an egg, flat
 * underneath and highest just behind the middle; the buttons are at -z.
 */
function shellGeometry(): SphereGeometry {
  const geometry = new SphereGeometry(1, 64, 40);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const front = -z;
    const full = Math.sign(x) * Math.abs(x) ** 0.8;
    const height = y > 0 ? HALF.height * rise(front) : HALF.base;
    position.setXYZ(i, full * halfWidth(front), y * height, z * HALF.length);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Height of the top of the shell above its base along the centre line, at `front`. */
function topAt(front: number) {
  return Math.sqrt(1 - front * front) * HALF.height * rise(front);
}

type Part = 'shell' | 'groove' | 'slot' | 'thumb' | 'base';

/** Rounded-rectangle test in the shell's unit coordinates. */
function inside(a: number, b: number, a0: number, a1: number, b0: number, b1: number, pad = 0) {
  return a > a0 - pad && a < a1 + pad && b > b0 - pad && b < b1 + pad;
}

/** What part of the mouse a point on the unit sphere is: seams, buttons, the wheel slot. */
function partAt(x: number, y: number, z: number): Part {
  const seam = 0.007;
  if (y < -0.18) return 'base';
  if (Math.abs(y + 0.18) < 0.018) return 'groove';
  // Thumb buttons on the left flank, split in two.
  if (x < -0.6 && y > 0.12) {
    for (const [z0, z1] of [
      [-0.44, -0.17],
      [-0.15, 0.12],
    ] as const) {
      if (inside(z, y, z0, z1, 0.2, 0.48)) return 'thumb';
      if (inside(z, y, z0, z1, 0.2, 0.48, seam * 1.2)) return 'groove';
    }
  }
  if (y < 0) return 'shell';
  // Wheel slot and the DPI button behind it.
  if (inside(x, z, -0.1, 0.1, -0.6, -0.37)) return 'slot';
  if (inside(x, z, -0.07, 0.07, -0.29, -0.2) && !inside(x, z, -0.07, 0.07, -0.29, -0.2, -0.02))
    return 'groove';
  // Left and right buttons: split down the middle, cut off across the back and down the sides.
  const back = -0.12 - 0.25 * x * x;
  if (z < back + 0.008 && Math.abs(x) < 0.6 + seam) {
    if (Math.abs(z - back) < 0.0045) return 'groove';
    if (Math.abs(x) < seam && z < -0.6) return 'groove';
    if (Math.abs(Math.abs(x) - 0.6) < seam) return 'groove';
  }
  return 'shell';
}

/** The cloud logo near the back, in millimetres across (x) and along (z) the shell. */
function inLogo(mx: number, mz: number) {
  const circle = (cx: number, cz: number, r: number) => (mx - cx) ** 2 + (mz - cz) ** 2 < r * r;
  const base = Math.abs(mx) < 5.5 && mz > 27.5 && mz < 31;
  return (
    base ||
    circle(-5.5, 29.25, 1.75) ||
    circle(5.5, 29.25, 1.75) ||
    circle(-2.6, 27.4, 2.5) ||
    circle(1.6, 26.4, 3.3)
  );
}

/** How much of one texel the logo covers, 0 to 255, sampled 4 x 4 so its edge is smooth. */
function logoCover(px: number, py: number, width: number, height: number) {
  let hits = 0;
  for (let sy = 0; sy < 4; sy++) {
    const theta = ((py + (sy + 0.5) / 4) / height) * Math.PI;
    for (let sx = 0; sx < 4; sx++) {
      const phi = ((px + (sx + 0.5) / 4) / width) * Math.PI * 2;
      const mx = -Math.cos(phi) * Math.sin(theta) * HALF.width * 1000;
      const mz = Math.sin(phi) * Math.sin(theta) * HALF.length * 1000;
      // Drawn at 70 % of the size it is defined at, about 11 mm across.
      if (inLogo(mx / 0.7, (mz - 31) / 0.7 + 29)) hits++;
    }
  }
  return Math.round((hits / 16) * 255);
}

const COLORS: Record<Part, [number, number, number]> = {
  shell: [214, 210, 201],
  groove: [158, 154, 147],
  slot: [18, 18, 20],
  thumb: [196, 192, 183],
  base: [52, 53, 58],
};
const HEIGHTS: Record<Part, number> = { shell: 0.5, groove: 0.3, slot: 0, thumb: 0.62, base: 0.5 };

/**
 * Paints the shell's colour and bump maps, and the logo's mask, pixel by
 * pixel in the sphere's own UV layout so every seam lands on the surface.
 */
function shellTextures() {
  const width = 1024;
  const height = 512;
  const color = createCanvas(width, height);
  const bump = createCanvas(width, height);
  const logo = createCanvas(width, height);
  const colorData = color.ctx.createImageData(width, height);
  const bumpData = bump.ctx.createImageData(width, height);
  const logoData = logo.ctx.createImageData(width, height);
  const rng = createRng(41);
  for (let py = 0; py < height; py++) {
    // SphereGeometry: canvas row is the polar angle, column the azimuth.
    const theta = ((py + 0.5) / height) * Math.PI;
    for (let px = 0; px < width; px++) {
      const phi = ((px + 0.5) / width) * Math.PI * 2;
      const x = -Math.cos(phi) * Math.sin(theta);
      const y = Math.cos(theta);
      const z = Math.sin(phi) * Math.sin(theta);
      const part = partAt(x, y, z);
      // Fine moulded texture: a faint speckle in colour and surface.
      const grain = rng() - 0.5;
      const [r, g, b] = COLORS[part];
      const i = (py * width + px) * 4;
      colorData.data[i] = r + grain * 4;
      colorData.data[i + 1] = g + grain * 4;
      colorData.data[i + 2] = b + grain * 4;
      colorData.data[i + 3] = 255;
      const level = Math.round((HEIGHTS[part] + grain * 0.03) * 255);
      bumpData.data[i] = level;
      bumpData.data[i + 1] = level;
      bumpData.data[i + 2] = level;
      bumpData.data[i + 3] = 255;
      const cover = y > 0.5 ? logoCover(px, py, width, height) : 0;
      logoData.data[i] = cover;
      logoData.data[i + 1] = cover;
      logoData.data[i + 2] = cover;
      logoData.data[i + 3] = 255;
    }
  }
  color.ctx.putImageData(colorData, 0, 0);
  bump.ctx.putImageData(bumpData, 0, 0);
  logo.ctx.putImageData(logoData, 0, 0);
  return {
    map: canvasTexture(color.canvas),
    bumpMap: canvasTexture(bump.canvas, { color: false }),
    alphaMap: canvasTexture(logo.canvas, { color: false }),
  };
}

/** Rubber tread round the scroll wheel: fine ribs across it. */
function treadTexture() {
  const { canvas, ctx } = createCanvas(256, 16);
  ctx.fillStyle = '#3a3b40';
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillStyle = '#1d1e21';
  for (let i = 0; i < 36; i++) ctx.fillRect((i * 256) / 36, 0, 2.6, 16);
  return canvasTexture(canvas);
}

/**
 * A wireless mouse in the keyboard's off-white: split left and right buttons,
 * a ribbed wheel in its slot, a DPI button, two thumb buttons on the left,
 * a dark base and a cloud logo that lights up with the rest of the RGB.
 */
export function buildMouse(strips: MeshBasicMaterial[]) {
  const group = new Group();
  const { map, bumpMap, alphaMap } = shellTextures();
  const geometry = shellGeometry();
  const body = makeMesh(
    geometry,
    new MeshStandardMaterial({ map, bumpMap, bumpScale: 1.2, roughness: 0.5 }),
  );
  body.position.y = HALF.base;
  group.add(body);

  // The logo is a skin over the shell, masked to the cloud: a smoky window
  // that reads grey when off and lets the RGB through when on.
  const glow = new MeshBasicMaterial({
    alphaMap,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  strips.push(glow);
  const logo = makeMesh(geometry, glow, { castShadow: false });
  logo.scale.setScalar(1.002);
  logo.position.y = HALF.base;
  group.add(logo);

  // Wheel: ribbed rubber, standing about 3 mm proud of the slot.
  const wheelFront = 0.485;
  const radius = 0.0055;
  const wheel = makeMesh(
    new CylinderGeometry(radius, radius, 0.0042, 40).rotateZ(Math.PI / 2),
    new MeshStandardMaterial({ map: treadTexture(), roughness: 0.85 }),
    { castShadow: false },
  );
  wheel.position.set(0, HALF.base + topAt(wheelFront) - radius + 0.003, -wheelFront * HALF.length);
  group.add(wheel);
  return group;
}
