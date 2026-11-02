import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { makeMesh, markDynamic } from '@/intro/shared/render/meshes';

import { extrude, roundedRect } from './shapes';
import { softGlow } from './softGlow';
import { fanStickerTexture } from './textures';
import { Led } from './towerLeds';

export const FAN_SIZE = 0.12;
const FAN_DEPTH = 0.025;
const BLADES = 9;
/** Radius of the round duct the blades turn in. */
const DUCT = 0.0572;
/** Mounting holes sit 105 mm apart. */
const HOLE = 0.0525;
/**
 * Glow of the lit rings at full RGB: rgb.ts paints up to about 3, so this
 * lands near 1.3, over the night bloom's threshold, and the rings halo.
 */
const FAN_GLOW = 0.44;
/** The ring round the hub, just outside its cap. */
const HUB_RING_INNER = 0.0185;
const HUB_RING_OUTER = 0.0225;
/** How far a fan's glow reaches from its axis, past the ring onto the frame. */
const GLOW_REACH = 0.08;
/** Brightness of the glow at distances from the axis, in metres: the rings, and a little between them. */
const GLOW_STOPS: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.016, 0],
  [0.0205, 0.55],
  [0.031, 0.16],
  [0.042, 0.22],
  [0.0535, 1],
  [0.058, 0.8],
  [GLOW_REACH, 0],
];

/** The glow's brightness at `metres` from the fan's axis, 0 to 1. */
export function fanGlowAt(metres: number): number {
  for (let i = 1; i < GLOW_STOPS.length; i++) {
    const [fromAt = 0, from = 0] = GLOW_STOPS[i - 1] ?? [];
    const [toAt = 0, to = 0] = GLOW_STOPS[i] ?? [];
    if (metres <= toAt) return from + ((to - from) * (metres - fromAt)) / (toAt - fromAt);
  }
  return 0;
}

/** One swept blade with a twist, so it reads as a real impeller and not a pinwheel. */
function bladeGeometry(): BufferGeometry {
  const inner = 0.02;
  const outer = 0.0555;
  const sweep = 0.62;
  const shape = new Shape();
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = inner + (outer - inner) * t;
    const a = t * t * 0.35;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const r = inner + (outer - inner) * t;
    const a = t * t * 0.35 + sweep * (0.55 + 0.45 * t);
    shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geometry = new ShapeGeometry(shape, 8);
  // Pitch: the leading edge sits forward, the trailing edge back, with a
  // little camber so the blade catches light along a curve.
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const angle = Math.atan2(y, x);
    const r = Math.hypot(x, y);
    const camber = Math.sin(Math.min(Math.max(angle / sweep, 0), 1) * Math.PI) * 0.0016;
    position.setZ(i, 0.002 + (0.3 - angle) * 0.014 + camber - (r - inner) * 0.02);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The frame: a square with rounded corners round the duct, mounting holes in
 * the corners, and on the exhaust side (-z) the motor plate held by four struts.
 */
function frameGeometry(): BufferGeometry {
  const outline = roundedRect(new Shape(), 0, 0, FAN_SIZE, FAN_SIZE, 0.0055);
  outline.holes.push(new Path().absarc(0, 0, DUCT, 0, Math.PI * 2, true));
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      outline.holes.push(new Path().absarc(sx * HOLE, sy * HOLE, 0.0023, 0, Math.PI * 2, true));
    }
  }
  const parts: BufferGeometry[] = [extrude(outline, FAN_DEPTH, 0.0012, 32)];
  // Motor plate and four struts on the exhaust side.
  const plateZ = -FAN_DEPTH / 2 + 0.0015;
  parts.push(
    new CylinderGeometry(0.0205, 0.0205, 0.003, 32).rotateX(Math.PI / 2).translate(0, 0, plateZ),
  );
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    const length = DUCT - 0.02 + 0.004;
    const strut = new BoxGeometry(length, 0.0036, 0.003);
    strut.translate(0.02 + length / 2, 0, plateZ);
    strut.rotateZ(angle);
    parts.push(strut);
  }
  const merged = mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));
  parts.forEach((part) => part.dispose());
  return merged;
}

/**
 * The rounded lips where the duct meets each face, and the rim of the hub cap:
 * thin satin beads that catch a line of light, so the fan reads as a ring
 * round its blades instead of a black square.
 */
function lipGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const sz of [-1, 1]) {
    parts.push(
      new TorusGeometry(DUCT + 0.0006, 0.0011, 6, 64).translate(
        0,
        0,
        sz * (FAN_DEPTH / 2 - 0.0004),
      ),
    );
  }
  parts.push(new TorusGeometry(0.0195, 0.0007, 6, 48).translate(0, 0, 0.0075));
  const merged = mergeGeometries(parts.map((part) => part.toNonIndexed()));
  parts.forEach((part) => part.dispose());
  return merged;
}

/** Grey rubber pads pressed into the corners, both faces. */
function padGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pad = roundedRect(new Shape(), 0, 0, 0.012, 0.012, 0.003);
        pad.holes.push(new Path().absarc(0, 0, 0.0028, 0, Math.PI * 2, true));
        const x = sx * (HOLE + 0.0012);
        const y = sy * (HOLE + 0.0012);
        parts.push(extrude(pad, 0.0012, 0, 8).translate(x, y, sz * (FAN_DEPTH / 2 + 0.0008)));
      }
    }
  }
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

/**
 * The ARGB ring: a thin frosted annulus in each mouth of the duct, just
 * inside the lip, where the case's fan bracket leaves it in view. It lies
 * flat across the mouth, so it shows as a whole ring from any angle in front
 * of the fan (a band down inside the duct only ever showed its far side, as
 * a crescent). A second, smaller ring round the hub lights the fan from the
 * middle too, so it reads as an RGB fan from across the room.
 */
function ringGeometry(): BufferGeometry {
  const inner = DUCT - 0.0095;
  const outer = DUCT - 0.0006;
  const z = FAN_DEPTH / 2 - 0.0012;
  const parts = [
    new RingGeometry(inner, outer, 72).translate(0, 0, z),
    new RingGeometry(inner, outer, 72).rotateY(Math.PI).translate(0, 0, -z),
    new RingGeometry(HUB_RING_INNER, HUB_RING_OUTER, 40).translate(0, 0, z),
    new RingGeometry(HUB_RING_INNER, HUB_RING_OUTER, 40).rotateY(Math.PI).translate(0, 0, -z),
  ];
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

let shared: {
  frame: BufferGeometry;
  pads: BufferGeometry;
  lips: BufferGeometry;
  blades: BufferGeometry;
  hub: BufferGeometry;
  sticker: BufferGeometry;
  frameMaterial: MeshStandardMaterial;
  padMaterial: MeshStandardMaterial;
  lipMaterial: MeshStandardMaterial;
  bladeMaterial: MeshStandardMaterial;
  hubMaterial: MeshStandardMaterial;
  ring: BufferGeometry;
  stickerMaterial: MeshStandardMaterial;
} | null = null;

function sharedParts() {
  if (shared) return shared;
  const blade = bladeGeometry();
  const bladeCopies = Array.from({ length: BLADES }, (_, i) =>
    blade.clone().rotateZ((i / BLADES) * Math.PI * 2),
  );
  // The rotor hub: a cup with a gently domed cap on the intake side.
  const cup = new CylinderGeometry(0.0195, 0.0195, 0.016, 32, 1, true).rotateX(Math.PI / 2);
  const dome = new SphereGeometry(0.06, 32, 4, 0, Math.PI * 2, 0, Math.asin(0.0195 / 0.06))
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0.008 - 0.06 * Math.cos(Math.asin(0.0195 / 0.06)));
  const hub = mergeGeometries([cup.toNonIndexed(), dome.toNonIndexed()]);
  cup.dispose();
  dome.dispose();
  const blades = mergeGeometries([...bladeCopies]);
  blade.dispose();
  bladeCopies.forEach((copy) => copy.dispose());

  shared = {
    frame: frameGeometry(),
    pads: padGeometry(),
    lips: lipGeometry(),
    blades,
    hub,
    sticker: new CircleGeometry(0.0175, 32).rotateY(Math.PI),
    ring: ringGeometry(),
    frameMaterial: new MeshStandardMaterial({ color: '#1a1b1f', roughness: 0.52, metalness: 0.05 }),
    padMaterial: new MeshStandardMaterial({ color: '#2b2c30', roughness: 0.9 }),
    lipMaterial: new MeshStandardMaterial({ color: '#34363c', roughness: 0.36, metalness: 0.1 }),
    // Satin black blades with a slight sheen along their camber.
    bladeMaterial: new MeshStandardMaterial({
      color: '#1c1d21',
      roughness: 0.38,
      side: DoubleSide,
    }),
    hubMaterial: new MeshStandardMaterial({ color: '#17181b', roughness: 0.3, metalness: 0.2 }),
    stickerMaterial: new MeshStandardMaterial({ map: fanStickerTexture(), roughness: 0.5 }),
  };
  return shared;
}

export interface Fan {
  group: Group;
  rotor: Group;
  /** The fan's RGB colour, set each frame; a frosted ring on each face shows a softened copy. */
  ring: MeshBasicMaterial;
  /** The light the ring throws on the blades and frame, drawn over them; black until painted. */
  glow: MeshBasicMaterial;
}

/**
 * 120 mm fan with its intake side to +z: struts and the motor sticker are on
 * the -z side. Spin `rotor.rotation.z`. The glow sits `glowZ` in front of the
 * fan: in its mouth unless something stands in the way, as the case's mesh
 * does for the front fans.
 */
export function createFan(glowZ = FAN_DEPTH / 2 + 0.0005): Fan {
  const parts = sharedParts();
  const group = new Group();
  group.add(makeMesh(parts.frame, parts.frameMaterial, { castShadow: false }));
  group.add(makeMesh(parts.pads, parts.padMaterial, { castShadow: false }));
  group.add(makeMesh(parts.lips, parts.lipMaterial, { castShadow: false }));
  const sticker = makeMesh(parts.sticker, parts.stickerMaterial, { castShadow: false });
  sticker.position.z = -FAN_DEPTH / 2 - 0.0001;
  group.add(sticker);

  const rotor = markDynamic(new Group());
  rotor.add(makeMesh(parts.blades, parts.bladeMaterial, { castShadow: false }));
  rotor.add(makeMesh(parts.hub, parts.hubMaterial, { castShadow: false }));
  group.add(rotor);

  // Frosted but not washed out: the ring is thin, so its colour must be clear to read.
  const led = new Led(FAN_GLOW, '#2c2e33', 0.04);
  const ring = makeMesh(parts.ring, led.material, { castShadow: false, receiveShadow: false });
  ring.onBeforeRender = () => led.sync();
  group.add(ring);

  const glow = softGlow(GLOW_REACH, GLOW_REACH, {
    falloff: (out) => fanGlowAt(out * GLOW_REACH),
    rings: 26,
  });
  glow.mesh.position.z = glowZ;
  group.add(glow.mesh);
  return { group, rotor, ring: led.source, glow: glow.material };
}
