import {
  CylinderGeometry,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  type BufferGeometry,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';
import { markLive } from '@/intro/shared/render/materials';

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
 * Right-handed: the top leans down to the right, so the hand rests turned a
 * little onto its side, and stays full height along the middle and left.
 */
function lean(side: number, y: number) {
  return y > 0 ? 1 - 0.16 * Math.max(side, 0) ** 1.5 + 0.03 * Math.max(-side, 0) : 1;
}

/**
 * Width scale on the flanks: the left swells out low into a thumb rest with
 * a shallow groove above it where the thumb lies under the side buttons; the
 * right falls in a little under the ring finger.
 */
function flank(side: number, y: number, front: number) {
  const along = Math.exp(-(((front + 0.05) / 0.5) ** 2));
  if (side < 0) {
    const rest = 0.11 * along * Math.max(1 - Math.max(y, 0) / 0.3, 0);
    const groove = 0.035 * along * Math.exp(-(((y - 0.32) / 0.14) ** 2));
    return 1 + (rest - groove) * Math.min(-side * 1.6, 1);
  }
  return 1 - 0.04 * along * Math.exp(-(((y - 0.15) / 0.25) ** 2)) * Math.min(side * 1.6, 1);
}

/**
 * The shell is a sphere turned so its poles are the tip and the tail, which
 * keeps its texture even over the top where the seams are: a sphere point
 * (bx, by, bz) becomes (bz, bx, by) on the mouse, and the texture's wrap
 * falls underneath.
 */
function unit(bx: number, by: number, bz: number): [number, number, number] {
  return [bz, bx, by];
}

/**
 * Shell: a sphere pulled into a mouse, fuller at the sides than an egg, flat
 * underneath and highest just behind the middle; the buttons are at -z.
 */
function shellGeometry(): SphereGeometry {
  const geometry = new SphereGeometry(1, 64, 48);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = unit(position.getX(i), position.getY(i), position.getZ(i));
    const front = -z;
    const full = Math.sign(x) * Math.abs(x) ** 0.8;
    const height = y > 0 ? HALF.height * rise(front) : HALF.base;
    position.setXYZ(
      i,
      full * halfWidth(front) * flank(full, y, front),
      y * height * lean(full, y),
      z * HALF.length,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The part of the shell the logo can light: the triangles that touch the
 * logo's patch of the UV layout (see shellTextures), so the skin over it
 * doesn't draw the whole mouse a second time.
 */
function logoPatch(shell: BufferGeometry): BufferGeometry {
  const uv = shell.getAttribute('uv');
  const index = shell.getIndex();
  if (!index) return shell;
  const inPatch = (vertex: number) => {
    const fromTop = 1 - uv.getY(vertex);
    return Math.abs(uv.getX(vertex) - 0.5) < 0.08 && fromTop > 0.23 && fromTop < 0.44;
  };
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (inPatch(a) || inPatch(b) || inPatch(c)) kept.push(a, b, c);
  }
  const patch = shell.clone();
  patch.setIndex(kept);
  return patch;
}

/** Height of the top of the shell above its base along the centre line, at `front`. */
function topAt(front: number) {
  return Math.sqrt(1 - front * front) * HALF.height * rise(front);
}

const PARTS = ['shell', 'groove', 'slot', 'thumb', 'base'] as const;
type Part = (typeof PARTS)[number];

/** Half-width of a parting line between two moulded parts, in millimetres. */
const SEAM = 0.42;

/** Signed distance (mm) from a point to a rounded rectangle; negative inside. */
function boxDistance(
  a: number,
  b: number,
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  radius: number,
) {
  const qa = Math.abs(a - (a0 + a1) / 2) - (a1 - a0) / 2 + radius;
  const qb = Math.abs(b - (b0 + b1) / 2) - (b1 - b0) / 2 + radius;
  const outside = Math.hypot(Math.max(qa, 0), Math.max(qb, 0));
  return outside + Math.min(Math.max(qa, qb), 0) - radius;
}

/** The wheel's slot and the DPI button behind it, across (x) and along (z) the top in mm. */
const SLOT = { x: 4.2, z0: -38.5, z1: -21.5 };
const DPI = { x: 3.2, z0: -18.5, z1: -13.5 };
/** The two thumb buttons on the left flank, along (z) and up (y) it in mm. */
const THUMB = [
  { z0: -27, z1: -11.5 },
  { z0: -10, z1: 5.5 },
];

/**
 * What part of the mouse a point on the unit shell is: the base, the parting
 * lines between moulded parts, the wheel slot or a thumb button. Seams are
 * measured in millimetres on the shell so they are the same width everywhere.
 */
function partAt(x: number, y: number, z: number): Part {
  // Parting line between the shell and the dark base, just under the widest point.
  if (y < -0.24) return 'base';
  if (y < -0.12) return 'groove';
  const front = -z;
  const half = halfWidth(front) * 1000;
  const mx = Math.sign(x) * Math.abs(x) ** 0.8 * half;
  const mz = z * HALF.length * 1000;
  const my = y * HALF.height * rise(front) * 1000;
  if (x < -0.55 && y > 0.05) {
    for (const button of THUMB) {
      const d = boxDistance(mz, my, button.z0, button.z1, 5.5, 13.5, 2.2);
      if (d < -SEAM) return 'thumb';
      if (d < SEAM) return 'groove';
    }
  }
  if (y < 0.3) return 'shell';
  const slot = boxDistance(mx, mz, -SLOT.x, SLOT.x, SLOT.z0, SLOT.z1, 2.6);
  if (slot < 0) return 'slot';
  if (slot < SEAM * 1.4) return 'groove';
  if (Math.abs(boxDistance(mx, mz, -DPI.x, DPI.x, DPI.z0, DPI.z1, 1.4)) < SEAM) return 'groove';
  // Left and right buttons: split down the middle in front of the wheel, a
  // channel for the wheel and DPI button behind it, cut across the back and
  // down each side.
  const back = (-0.12 - 0.25 * x * x) * HALF.length * 1000;
  const side = 0.6 ** 0.8 * half;
  if (mz < back + SEAM) {
    if (Math.abs(mz - back) < SEAM && Math.abs(mx) < side + SEAM) return 'groove';
    if (mz < SLOT.z0 && Math.abs(mx) < SEAM * 1.5) return 'groove';
    if (mz > SLOT.z1 && Math.abs(Math.abs(mx) - SLOT.x) < SEAM) return 'groove';
    if (Math.abs(Math.abs(mx) - side) < SEAM) return 'groove';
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

/** Where a texel's sample lands on the unit shell. */
function shellPoint(u: number, v: number) {
  const theta = v * Math.PI;
  const phi = u * Math.PI * 2;
  return unit(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
}

/** How much of one texel the logo covers, 0 to 255, sampled 4 x 4 so its edge is smooth. */
function logoCover(px: number, py: number, width: number, height: number) {
  let hits = 0;
  for (let sy = 0; sy < 4; sy++) {
    for (let sx = 0; sx < 4; sx++) {
      const [x, y, z] = shellPoint((px + (sx + 0.5) / 4) / width, (py + (sy + 0.5) / 4) / height);
      if (y < 0.5) continue;
      const mx = x * HALF.width * 1000;
      const mz = z * HALF.length * 1000;
      // Drawn at 50 % of the size it is defined at, about 8 mm across.
      if (inLogo(mx / 0.5, (mz - 31) / 0.5 + 29)) hits++;
    }
  }
  return Math.round((hits / 16) * 255);
}

/** Colour, relief and roughness of each part: satin shell, dull seams, dark slot. */
const LOOK: Record<Part, { color: [number, number, number]; height: number; rough: number }> = {
  shell: { color: [212, 208, 199], height: 0.55, rough: 0.6 },
  groove: { color: [58, 56, 53], height: 0.08, rough: 0.9 },
  slot: { color: [16, 16, 18], height: 0, rough: 0.9 },
  thumb: { color: [196, 192, 183], height: 0.68, rough: 0.5 },
  base: { color: [50, 51, 56], height: 0.5, rough: 0.7 },
};

/**
 * Averages the look over a texel: one look where all four corners are the
 * same part, 4 x 4 samples where a seam crosses it, so parting lines come out
 * crisp and unstepped. Seams are several texels wide, so corners catch them.
 */
function texelLook(px: number, py: number, width: number, height: number, grid: Uint8Array) {
  const row = width + 1;
  const first = grid[py * row + px] ?? 0;
  if (
    grid[py * row + px + 1] === first &&
    grid[(py + 1) * row + px] === first &&
    grid[(py + 1) * row + px + 1] === first
  ) {
    return LOOK[PARTS[first] ?? 'shell'];
  }
  const sum = { color: [0, 0, 0] as [number, number, number], height: 0, rough: 0 };
  for (let sy = 0; sy < 4; sy++) {
    for (let sx = 0; sx < 4; sx++) {
      const [x, y, z] = shellPoint((px + (sx + 0.5) / 4) / width, (py + (sy + 0.5) / 4) / height);
      const look = LOOK[partAt(x, y, z)];
      sum.color[0] += look.color[0] / 16;
      sum.color[1] += look.color[1] / 16;
      sum.color[2] += look.color[2] / 16;
      sum.height += look.height / 16;
      sum.rough += look.rough / 16;
    }
  }
  return sum;
}

/** The part at every texel corner, shared by the four texels that meet there. */
function partGrid(width: number, height: number) {
  const grid = new Uint8Array((width + 1) * (height + 1));
  const cosPhi = new Float32Array(width + 1);
  const sinPhi = new Float32Array(width + 1);
  for (let px = 0; px <= width; px++) {
    cosPhi[px] = Math.cos((px / width) * Math.PI * 2);
    sinPhi[px] = Math.sin((px / width) * Math.PI * 2);
  }
  for (let py = 0; py <= height; py++) {
    const theta = (py / height) * Math.PI;
    const ring = Math.sin(theta);
    const along = Math.cos(theta);
    for (let px = 0; px <= width; px++) {
      // The same turn as unit(): (bx, by, bz) -> (bz, bx, by).
      const x = (sinPhi[px] ?? 0) * ring;
      const y = -(cosPhi[px] ?? 0) * ring;
      grid[py * (width + 1) + px] = PARTS.indexOf(partAt(x, y, along));
    }
  }
  return grid;
}

/**
 * Paints the shell's colour, its relief (red) and roughness (green) in one
 * map, and the logo's mask, texel by texel in the sphere's own UV layout so
 * every seam lands on the surface.
 */
function shellTextures() {
  const width = 1024;
  const height = 512;
  const canvases = [0, 1, 2].map(() => createCanvas(width, height));
  const images = canvases.map(({ ctx }) => ctx.createImageData(width, height));
  const [colorData, surfaceData, logoData] = images.map((image) => image.data);
  if (!colorData || !surfaceData || !logoData) throw new Error('mouse textures');
  const rng = createRng(41);
  const grid = partGrid(width, height);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const look = texelLook(px, py, width, height, grid);
      // Fine moulded texture: a faint speckle in colour and surface.
      const grain = rng() - 0.5;
      const i = (py * width + px) * 4;
      colorData[i] = look.color[0] + grain * 3;
      colorData[i + 1] = look.color[1] + grain * 3;
      colorData[i + 2] = look.color[2] + grain * 3;
      colorData[i + 3] = 255;
      surfaceData[i] = Math.round((look.height + grain * 0.025) * 255);
      surfaceData[i + 1] = Math.round((look.rough + grain * 0.04) * 255);
      surfaceData[i + 3] = 255;
      // The logo sits on top of the hump: the middle columns, a third of the way from the tail.
      const onHump = py > height * 0.25 && py < height * 0.42 && Math.abs(px / width - 0.5) < 0.07;
      const cover = onHump ? logoCover(px, py, width, height) : 0;
      logoData[i] = cover;
      logoData[i + 1] = cover;
      logoData[i + 2] = cover;
      logoData[i + 3] = 255;
    }
  }
  canvases.forEach(({ ctx }, index) => {
    const image = images[index];
    if (image) ctx.putImageData(image, 0, 0);
  });
  const [color, surface, logo] = canvases.map(({ canvas }) => canvas);
  if (!color || !surface || !logo) throw new Error('mouse textures');
  const surfaceMap = canvasTexture(surface, { color: false });
  return {
    map: canvasTexture(color),
    bumpMap: surfaceMap,
    roughnessMap: surfaceMap,
    alphaMap: canvasTexture(logo, { color: false }),
  };
}

/**
 * Scroll wheel: a grey rubber tyre with deep ribs across its tread, on a dark
 * plastic hub that shows as a thin rim on each side, down in the black slot. Axis along x.
 */
function wheel(radius: number, width: number) {
  const group = new Group();
  const ribs = 44;
  const tyre = new CylinderGeometry(radius, radius, width * 0.78, ribs * 2, 1);
  const position = tyre.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const r = Math.hypot(x, z);
    if (r < radius * 0.5) continue;
    const step = Math.round(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * ribs * 2);
    const scale = step % 2 === 0 ? 1 : 0.92;
    position.setX(i, x * scale);
    position.setZ(i, z * scale);
  }
  tyre.computeVertexNormals();
  tyre.rotateZ(Math.PI / 2);
  group.add(
    makeMesh(tyre, new MeshStandardMaterial({ color: '#6a6c71', roughness: 0.92 }), {
      castShadow: false,
    }),
  );
  const hub = new MeshStandardMaterial({ color: '#1d1e21', roughness: 0.6 });
  for (const side of [-1, 1]) {
    const rim = makeMesh(
      new CylinderGeometry(radius * 0.93, radius * 0.93, width * 0.11, 40).rotateZ(Math.PI / 2),
      hub,
      { castShadow: false },
    );
    rim.position.x = side * width * 0.445;
    group.add(rim);
  }
  return group;
}

/**
 * A wireless mouse in the keyboard's off-white: split left and right buttons
 * with a channel for the wheel and DPI button, a ribbed wheel in its slot, two
 * thumb buttons on the left, a dark base and a cloud logo that lights up with
 * the rest of the RGB. Wireless, so no cable.
 */
export function buildMouse(strips: MeshBasicMaterial[]) {
  const group = new Group();
  const { map, bumpMap, roughnessMap, alphaMap } = shellTextures();
  const geometry = shellGeometry();
  const body = makeMesh(
    geometry,
    // Satin moulded plastic: soft highlights, no gloss.
    new MeshStandardMaterial({ map, bumpMap, bumpScale: 1.6, roughnessMap, roughness: 1 }),
  );
  body.position.y = HALF.base;
  group.add(body);

  // The logo is a skin over the shell, masked to the cloud: a smoky window
  // that reads grey when off and lets the RGB through when on.
  const glow = markLive(
    new MeshBasicMaterial({
      alphaMap,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  strips.push(glow);
  const logo = makeMesh(logoPatch(geometry), glow, { castShadow: false });
  logo.scale.setScalar(1.002);
  logo.position.y = HALF.base;
  group.add(logo);

  // Wheel: 20 mm across, standing about 3.5 mm proud of its slot.
  const wheelFront = -((SLOT.z0 + SLOT.z1) / 2) / (HALF.length * 1000);
  const radius = 0.0098;
  const scroll = wheel(radius, 0.0068);
  scroll.position.set(
    0,
    HALF.base + topAt(wheelFront) - radius + 0.0035,
    -wheelFront * HALF.length,
  );
  group.add(scroll);
  return group;
}
