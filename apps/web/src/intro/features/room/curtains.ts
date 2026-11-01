import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import { type Daylight, lerp3 } from '@/intro/shared/render/daylight';
import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

/** Wall face of the window; x grows into the room. */
const WALL = ROOM.minX;
/**
 * The rod stands far enough off the wall that the deepest fold behind it
 * still clears the sill's front edge (the sill used to poke through it).
 */
const ROD_X = WALL + 0.155;
const ROD_Y = WINDOW.y + WINDOW.height / 2 + 0.17;
/** The heading hangs this far below the rod's centre, from its rings. */
const HEADING_DROP = 0.035;
/** Cloth across, gathered, for each metre it hangs across. */
const FULLNESS = 1.9;
/** Size of one tile of the weave texture, in metres. */
const TILE = 0.3;
const ACROSS = 160;
const DOWN = 48;

/**
 * Brushed linen: warp threads that vary a little in tone, slubs where the
 * yarn thickens, and the weave itself in the bump map.
 */
function linenMaps(): {
  map: ReturnType<typeof canvasTexture>;
  bump: ReturnType<typeof canvasTexture>;
} {
  const size = 512;
  const rng = createRng(77);
  const tone = createCanvas(size);
  const bump = createCanvas(size);
  const slubs = fbm(size, { cellsX: 48, cellsY: 3, octaves: 3, seed: 78 });
  const color = tone.ctx.createImageData(size, size);
  const height = bump.ctx.createImageData(size, size);
  const warp = Array.from({ length: size }, () => 0.94 + rng() * 0.1);
  const weft = Array.from({ length: size }, () => 0.96 + rng() * 0.06);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const slub = Math.max(0, (slubs[i] ?? 0) - 0.62) * 1.6;
      // Over-under: alternate threads ride high in a checker.
      const over = (x + y) % 2 === 0 ? 1 : 0.6;
      const v = (warp[x] ?? 1) * (weft[y] ?? 1) * (1 + slub * 0.35);
      color.data[i * 4] = Math.min(255, 196 * v);
      color.data[i * 4 + 1] = Math.min(255, 200 * v);
      color.data[i * 4 + 2] = Math.min(255, 206 * v);
      color.data[i * 4 + 3] = 255;
      const h = Math.min(255, (over * 0.7 + slub) * 200);
      height.data[i * 4] = h;
      height.data[i * 4 + 1] = h;
      height.data[i * 4 + 2] = h;
      height.data[i * 4 + 3] = 255;
    }
  }
  tone.ctx.putImageData(color, 0, 0);
  bump.ctx.putImageData(height, 0, 0);
  return {
    map: canvasTexture(tone.canvas, { repeat: [1, 1] }),
    bump: canvasTexture(bump.canvas, { color: false, repeat: [1, 1] }),
  };
}

/**
 * Where the folds fall across one curtain: a phase that turns a full circle
 * per fold, with each fold its own width, and how deep it is. Real drapes are
 * never a regular sine: pleats bunch and spread where hands last pulled them.
 */
function foldProfile(width: number, seed: number) {
  const rng = createRng(seed);
  const centres: { u: number; rate: number; depth: number }[] = [];
  for (let u = 0; u < width + 0.1;) {
    const fold = 0.05 + rng() * 0.06;
    centres.push({ u: u + fold / 2, rate: (Math.PI * 2) / fold, depth: 0.02 + rng() * 0.03 });
    u += fold;
  }
  // Rate and depth eased between fold centres, so the cloth has no kinks.
  const at = (u: number) => {
    let i = 0;
    while (i < centres.length - 2 && (centres[i + 1]?.u ?? 0) < u) i++;
    const a = centres[i];
    const b = centres[i + 1] ?? a;
    if (!a || !b) return { rate: 0, depth: 0 };
    const t = b.u === a.u ? 0 : Math.min(1, Math.max(0, (u - a.u) / (b.u - a.u)));
    const s = t * t * (3 - 2 * t);
    return { rate: a.rate + (b.rate - a.rate) * s, depth: a.depth + (b.depth - a.depth) * s };
  };
  // Integrate the phase finely, then sample it anywhere.
  const steps = 800;
  const phase = new Float32Array(steps + 1);
  for (let k = 1; k <= steps; k++) {
    const u = ((k - 0.5) / steps) * width;
    phase[k] = (phase[k - 1] ?? 0) + (at(u).rate * width) / steps;
  }
  return (u: number) => {
    const f = Math.min(steps, Math.max(0, (u / width) * steps));
    const k = Math.floor(f);
    const p = (phase[k] ?? 0) + ((phase[Math.min(steps, k + 1)] ?? 0) - (phase[k] ?? 0)) * (f - k);
    return { phase: p, depth: at(u).depth };
  };
}

/**
 * One curtain drawn to the side: hanging from rings, its folds tight and
 * regular at the heading, falling looser and deeper towards a slightly
 * uneven hem. Each vertex carries how far down it hangs (for the hem's sway)
 * and how much of the window is behind it (for the light shining through).
 */
function curtain(width: number, height: number, centreZ: number, seed: number) {
  const geometry = new PlaneGeometry(width, height, ACROSS, DOWN);
  const position = geometry.getAttribute('position');
  const cloth = new Float32Array(position.count * 2);
  const profile = foldProfile(width, seed);
  const rng = createRng(seed + 1);
  const hem = Array.from({ length: ACROSS + 1 }, () => (rng() - 0.5) * 0.008);
  const wander = rng() * Math.PI * 2;
  const rings: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const u = x + width / 2;
    const hang = 0.5 - y / height;
    const { phase, depth } = profile(u);
    // Folds wander a little as they fall, and open out towards the hem.
    const drift = Math.sin(hang * 2.3 + u * 7 + wander) * 0.35 * hang;
    const open = 0.8 + 0.45 * hang;
    const z = Math.sin(phase + drift) * depth * open;
    // The cloth fans out a touch below, and the hem is never quite straight.
    const flare = 1 + 0.04 * hang * hang;
    const column = Math.round((u / width) * ACROSS);
    const lift = hang > 0.999 ? (hem[column] ?? 0) : 0;
    position.setXYZ(i, x * flare, y + lift, z);

    // Light through the cloth: only where the window's glass is behind it.
    const worldZ = centreZ - x * flare;
    const worldY = y + height / 2;
    const edge = (d: number, soft: number) => Math.min(1, Math.max(0, d / soft));
    const acrossGlass = edge(WINDOW.width / 2 - 0.06 - Math.abs(worldZ - WINDOW.z), 0.06);
    const upGlass = edge(WINDOW.height / 2 - 0.08 - Math.abs(worldY - WINDOW.y), 0.08);
    cloth[i * 2] = hang;
    cloth[i * 2 + 1] = acrossGlass * upGlass;
  }
  // A ring at the start of every fold along the heading, where the cloth
  // comes back to the rod's line.
  for (let k = 0; k <= 400; k++) {
    const u = (k / 400) * width;
    const before = profile(Math.max(0, u - width / 400)).phase;
    const now = profile(u).phase;
    if (k === 0 || Math.floor(now / (Math.PI * 2)) > Math.floor(before / (Math.PI * 2)))
      rings.push(centreZ - (u - width / 2));
  }
  geometry.setAttribute('cloth', new BufferAttribute(cloth, 2));
  geometry.computeVertexNormals();
  return { geometry, rings };
}

/**
 * The cloth: a slate linen, matte, barely taking the room's reflections
 * (a stronger environment lit every fold's edge in an electric-blue rim at
 * night). Its hem sways a few millimetres in the warm air rising off the
 * radiator, and by day and at dusk the window behind it shines through.
 */
function clothMaterial(width: number, height: number) {
  const { map, bump } = linenMaps();
  map.repeat.set((width * FULLNESS) / TILE, height / TILE);
  bump.repeat.copy(map.repeat);
  const material = new MeshStandardMaterial({
    color: '#474c54',
    map,
    bumpMap: bump,
    bumpScale: 0.6,
    roughness: 0.97,
    envMapIntensity: 0.35,
    side: DoubleSide,
  });
  const time = { value: 0 };
  const backlight = { value: new Color() };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.uniforms.backlight = backlight;
    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        'attribute vec2 cloth;\nuniform float time;\nvarying float vBacklit;\nvoid main() {',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vBacklit = cloth.y;
      float sway = cloth.x * cloth.x * cloth.x;
      transformed.z += sway * (sin(time * 0.53 + position.x * 5.0) * 0.004
        + sin(time * 1.21 + position.x * 13.0) * 0.0015);
      transformed.x += sway * sin(time * 0.37 + position.x * 3.0) * 0.002;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 backlight;\nvarying float vBacklit;\nvoid main() {')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      // Daylight through the weave takes on the dye's colour.
      totalEmissiveRadiance += backlight * diffuseColor.rgb * vBacklit;`,
      );
  };
  return { material, time, backlight };
}

const BACKLIGHT_EVENING = new Color('#ffb27a');
const BACKLIGHT_DAY = new Color('#f2f4f8');

/**
 * The curtain rod, its brackets and finials, and a curtain drawn to each side.
 * `sway` sets how far into their slow sway the curtains are, in seconds.
 */
export function buildCurtains(): {
  group: Group;
  daylight: Daylight;
  sway: (seconds: number) => void;
} {
  const group = new Group();
  const { z, width } = WINDOW;
  const steel = metal('#2a2b30', 0.4);
  const rodLength = width + 1.1;
  group.add(
    place(makeMesh(new CylinderGeometry(0.011, 0.011, rodLength, 16), steel), ROD_X, ROD_Y, z, [
      Math.PI / 2,
      0,
      0,
    ]),
  );
  for (const end of [-1, 1]) {
    group.add(
      place(
        makeMesh(new SphereGeometry(0.022, 16, 12), steel),
        ROD_X,
        ROD_Y,
        z + (end * rodLength) / 2,
      ),
    );
    group.add(
      place(
        box(ROD_X - WALL, 0.02, 0.02, steel),
        (WALL + ROD_X) / 2,
        ROD_Y,
        z + end * (rodLength / 2 - 0.12),
      ),
    );
  }

  const top = ROD_Y - HEADING_DROP;
  const drop = top - 0.015;
  const hung = 0.5;
  const { material, time, backlight } = clothMaterial(hung, drop);
  const ring = new TorusGeometry(0.018, 0.0028, 8, 20);
  const hook = new CylinderGeometry(0.0012, 0.0012, 0.016, 6);
  [
    [z - width / 2 - 0.12, 11],
    [z + width / 2 + 0.12, 23],
  ].forEach(([cz = 0, seed = 1]) => {
    const { geometry, rings } = curtain(hung, drop, cz, seed);
    // Casts, so the sun through the window catches the folds.
    const mesh = makeMesh(geometry, material);
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(ROD_X, top - drop / 2, cz);
    group.add(mesh);
    for (const rz of rings) {
      group.add(place(makeMesh(ring, steel, { castShadow: false }), ROD_X, ROD_Y - 0.004, rz));
      // The hook from the ring down into the heading's tape.
      group.add(place(makeMesh(hook, steel, { castShadow: false }), ROD_X, top + 0.006, rz));
    }
  });

  return {
    group,
    sway: (seconds) => (time.value = seconds),
    daylight: (t) => {
      const evening = lerp3(t, 0, 1, 0);
      const day = lerp3(t, 0, 0, 1);
      backlight.value
        .copy(BACKLIGHT_EVENING)
        .multiplyScalar(evening * 1.6)
        .add(BACKLIGHT_DAY.clone().multiplyScalar(day * 3));
    },
  };
}
