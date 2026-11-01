import { Group, MeshStandardMaterial, PlaneGeometry } from 'three';

import { BED, DESK, DOOR, ROOM, WINDOW } from '@/intro/shared/layout';
import { makeMesh } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** Texture pixels per metre of wall. */
const PPM = 320;
/** How far in front of the wall the wear sits: enough to never z-fight. */
const LIFT = 0.0015;
/** Top of the skirting boards. */
const SKIRTING = 0.08;

/** A rectangle on a wall in metres: `u` along the wall as seen from inside the room, `v` up. */
interface Patch {
  u: number;
  v: number;
}

interface WallSpec {
  /** Length of the wall, left to right as seen from inside the room. */
  length: number;
  draw: (paint: Painter) => void;
  /** Places the finished decal: centre and rotation about y. */
  x: number;
  z: number;
  rotationY: number;
  seed: number;
}

interface Painter {
  ctx: CanvasRenderingContext2D;
  rng: () => number;
  /** Converts wall metres to canvas pixels (y flipped: canvas y runs down). */
  at: (p: Patch) => [number, number];
  length: number;
}

/**
 * Soft darkening along the bottom (dust and mop splashes above the skirting),
 * the ceiling line and both corners, where real paint greys first.
 */
function grime({ ctx, at, length }: Painter) {
  const height = ROOM.ceilingY;
  const [, floorY] = at({ u: 0, v: SKIRTING });
  const [, riseY] = at({ u: 0, v: SKIRTING + 0.16 });
  const bottom = ctx.createLinearGradient(0, floorY, 0, riseY);
  bottom.addColorStop(0, 'rgba(48,40,32,0.16)');
  bottom.addColorStop(1, 'rgba(48,40,32,0)');
  ctx.fillStyle = bottom;
  ctx.fillRect(0, riseY, length * PPM, floorY - riseY);

  const [, topY] = at({ u: 0, v: height });
  const [, dropY] = at({ u: 0, v: height - 0.12 });
  const top = ctx.createLinearGradient(0, topY, 0, dropY);
  top.addColorStop(0, 'rgba(40,36,30,0.09)');
  top.addColorStop(1, 'rgba(40,36,30,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, topY, length * PPM, dropY - topY);

  const corner = 0.09 * PPM;
  for (const [x0, x1] of [
    [0, corner],
    [length * PPM, length * PPM - corner],
  ] as const) {
    const side = ctx.createLinearGradient(x0, 0, x1, 0);
    side.addColorStop(0, 'rgba(40,36,30,0.1)');
    side.addColorStop(1, 'rgba(40,36,30,0)');
    ctx.fillStyle = side;
    ctx.fillRect(Math.min(x0, x1), 0, corner, height * PPM);
  }
}

/**
 * Rubber scuffs where shoes, chair castors and bags have rubbed. Each is a
 * smear, not a line: a faint grey haze with a few fine parallel streaks in
 * it, darkest where the rubber first bit and fading out the way it slid.
 * They sit, mostly level, in a loose cluster round `centre`.
 */
function scuffs({ ctx, at, rng }: Painter, centre: Patch, spread: Patch, count: number) {
  ctx.lineCap = 'round';
  for (let n = 0; n < count; n++) {
    const u = centre.u + (rng() - 0.5) * 2 * spread.u;
    const v = Math.max(SKIRTING + 0.02, centre.v + (rng() - 0.5) * 2 * spread.v);
    const [x, y] = at({ u, v });
    const length = (0.04 + rng() * 0.1) * PPM;
    const angle = (rng() - 0.5) * 0.35 + (rng() < 0.5 ? Math.PI : 0);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const bow = (rng() - 0.5) * length * 0.12;
    const width = (0.006 + rng() * 0.012) * PPM;
    const path = (offset: number, reach: number) => {
      const ox = -dy * offset;
      const oy = dx * offset;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.quadraticCurveTo(
        x + ox + dx * reach * 0.5,
        y + oy + dy * reach * 0.5 + bow * reach,
        x + ox + dx * length * reach,
        y + oy + dy * length * reach,
      );
    };
    const fade = (alpha: number) => {
      const gradient = ctx.createLinearGradient(x, y, x + dx * length, y + dy * length);
      gradient.addColorStop(0, `rgba(58,56,56,${alpha})`);
      gradient.addColorStop(0.25, `rgba(58,56,56,${alpha * 0.8})`);
      gradient.addColorStop(1, 'rgba(58,56,56,0)');
      return gradient;
    };

    // The haze the rubber leaves round its streaks.
    ctx.filter = `blur(${(width * 0.35).toFixed(1)}px)`;
    ctx.strokeStyle = fade(0.05 + rng() * 0.04);
    ctx.lineWidth = width;
    path(0, 0.9);
    ctx.stroke();

    // The streaks themselves, fine and uneven in length.
    ctx.filter = 'blur(0.7px)';
    const streaks = 3 + Math.floor(rng() * 5);
    for (let s = 0; s < streaks; s++) {
      ctx.strokeStyle = fade(0.1 + rng() * 0.22);
      ctx.lineWidth = 0.6 + rng() * 1.1;
      path((rng() - 0.5) * width, 0.35 + rng() * 0.65);
      ctx.stroke();
    }
  }
  ctx.filter = 'none';
}

/** Greasy greyish smudges from hands reaching for something on the wall. */
function smudges({ ctx, at, rng }: Painter, centre: Patch, count: number) {
  for (let n = 0; n < count; n++) {
    const [x, y] = at({
      u: centre.u + (rng() - 0.5) * 0.16,
      v: centre.v + (rng() - 0.5) * 0.18,
    });
    const r = (0.012 + rng() * 0.02) * PPM;
    const blot = ctx.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, `rgba(70,62,52,${0.05 + rng() * 0.06})`);
    blot.addColorStop(1, 'rgba(70,62,52,0)');
    ctx.fillStyle = blot;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.6 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

function wearPanel(spec: WallSpec) {
  const height = ROOM.ceilingY;
  const width = Math.round(spec.length * PPM);
  const tall = Math.round(height * PPM);
  const { canvas, ctx } = createCanvas(width, tall);
  const painter: Painter = {
    ctx,
    rng: createRng(spec.seed),
    at: ({ u, v }) => [u * PPM, (height - v) * PPM],
    length: spec.length,
  };
  grime(painter);
  spec.draw(painter);

  const material = new MeshStandardMaterial({
    map: canvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    roughness: 1,
    envMapIntensity: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = makeMesh(new PlaneGeometry(spec.length, height), material, { castShadow: false });
  mesh.position.set(spec.x, height / 2, spec.z);
  mesh.rotation.y = spec.rotationY;
  return mesh;
}

/**
 * A decal over every wall with the wear a few years of living leaves: grime
 * above the skirting and in the corners, scuffs where things knock the wall
 * and fingermarks round the light switch. Drawn per wall, so none of it
 * repeats the way the tiling plaster does.
 */
export function buildWallWear(): Group {
  const group = new Group();
  group.name = 'wall-wear';
  const width = ROOM.maxX - ROOM.minX;
  const depth = ROOM.frontZ - ROOM.backZ;
  const midX = (ROOM.minX + ROOM.maxX) / 2;
  const midZ = (ROOM.backZ + ROOM.frontZ) / 2;

  // Back wall, seen facing -z: u runs with x.
  group.add(
    wearPanel({
      length: width,
      x: midX,
      z: ROOM.backZ + LIFT,
      rotationY: 0,
      seed: 401,
      draw: (p) => {
        // The chair gets shoved back against the wall left of the desk.
        scuffs(p, { u: 0.12 - ROOM.minX, v: 0.5 }, { u: 0.16, v: 0.12 }, 6);
        // Boots kicked off by the moving boxes.
        scuffs(p, { u: -0.9 - ROOM.minX, v: 0.14 }, { u: 0.25, v: 0.04 }, 5);
      },
    }),
  );

  // Right wall, seen facing +x: u runs with z from the back wall.
  group.add(
    wearPanel({
      length: depth,
      x: ROOM.maxX - LIFT,
      z: midZ,
      rotationY: -Math.PI / 2,
      seed: 402,
      draw: (p) => {
        // Where the backpack is dropped every evening.
        scuffs(p, { u: DESK.frontZ + 0.75 - ROOM.backZ, v: 0.22 }, { u: 0.18, v: 0.1 }, 6);
        // The bed's side rubbing a faint grey band along the wall.
        const [x0, y0] = p.at({ u: BED.footZ - ROOM.backZ, v: 0.5 });
        const [x1] = p.at({ u: depth - 0.05, v: 0.5 });
        const band = p.ctx.createLinearGradient(0, y0 - 0.05 * PPM, 0, y0 + 0.05 * PPM);
        band.addColorStop(0, 'rgba(60,54,46,0)');
        band.addColorStop(0.5, 'rgba(60,54,46,0.07)');
        band.addColorStop(1, 'rgba(60,54,46,0)');
        p.ctx.fillStyle = band;
        p.ctx.fillRect(x0, y0 - 0.05 * PPM, x1 - x0, 0.1 * PPM);
      },
    }),
  );

  // Front wall, seen facing +z: u runs against x from the right wall.
  const switchX = DOOR.x + DOOR.width / 2 + 0.07 + 0.14;
  group.add(
    wearPanel({
      length: width,
      x: midX,
      z: ROOM.frontZ - LIFT,
      rotationY: Math.PI,
      seed: 403,
      draw: (p) => {
        smudges(p, { u: ROOM.maxX - switchX, v: 1.2 }, 14);
        // Shoes scuffing the wall beside the door on the way in.
        scuffs(
          p,
          { u: ROOM.maxX - (DOOR.x + DOOR.width / 2 + 0.25), v: 0.16 },
          { u: 0.15, v: 0.05 },
          6,
        );
      },
    }),
  );

  // Left wall, seen facing -x: u runs against z from the front wall. The
  // window's opening is left clear.
  group.add(
    wearPanel({
      length: depth,
      x: ROOM.minX + LIFT,
      z: midZ,
      rotationY: Math.PI / 2,
      seed: 404,
      draw: (p) => {
        const [wx0, wy0] = p.at({
          u: ROOM.frontZ - (WINDOW.z + WINDOW.width / 2),
          v: WINDOW.y + WINDOW.height / 2,
        });
        const [wx1, wy1] = p.at({
          u: ROOM.frontZ - (WINDOW.z - WINDOW.width / 2),
          v: WINDOW.y - WINDOW.height / 2,
        });
        p.ctx.clearRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
      },
    }),
  );
  return group;
}
