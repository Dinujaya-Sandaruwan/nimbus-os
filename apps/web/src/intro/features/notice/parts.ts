import {
  CylinderGeometry,
  Group,
  type Material,
  type Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';

import { contactShadow, makeMesh } from '@/intro/shared/render/meshes';

/** A round-headed plastic pushpin, its point facing the cork (-z). */
export function pushpin(color: string) {
  const pin = new Group();
  const plastic = new MeshStandardMaterial({ color, roughness: 0.25 });
  pin.add(makeMesh(new SphereGeometry(0.0085, 16, 12), plastic));
  const neck = makeMesh(
    new CylinderGeometry(0.004, 0.006, 0.012, 12).rotateX(Math.PI / 2),
    plastic,
  );
  neck.position.z = -0.008;
  pin.add(neck);
  return pin;
}

/** How a card is shaped: a gentle bow across it, and its bottom edge curling off the cork. */
export interface CardShape {
  /** Sideways bow, in metres. */
  bow?: number;
  /** How far the bottom corners lift off the cork, in metres. */
  curl?: number;
}

/** Height of a card's surface above its base at (u, v), both in -0.5..0.5. */
function surface(u: number, v: number, bow: number, curl: number) {
  const below = Math.max(0, -2 * v);
  const side = 2 * Math.abs(u);
  return (
    (1 - 4 * u * u) * bow * 0.5 +
    Math.max(0, -v) * bow +
    curl * below * below * (0.3 + 0.7 * side * side)
  );
}

/**
 * A paper card pinned near its top: a slight bow so light rakes across it,
 * and the bottom edge lifting off the cork, most at the corners.
 */
export function card(
  width: number,
  height: number,
  material: Material,
  { bow = 0.004, curl = 0 }: CardShape = {},
) {
  const geometry = new PlaneGeometry(width, height, 12, 16);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    position.setZ(i, surface(position.getX(i) / width, position.getY(i) / height, bow, curl));
  }
  geometry.computeVertexNormals();
  return makeMesh(geometry, material, { castShadow: false });
}

/** Height of a card's surface above its base at a point on it, in metres. */
export function cardHeight(
  width: number,
  height: number,
  x: number,
  y: number,
  { bow = 0.004, curl = 0 }: CardShape = {},
) {
  return surface(x / width, y / height, bow, curl);
}

/** Turns a floor contact shadow upright so it lies on the wall, facing the room. */
function onWall(shadow: Mesh) {
  shadow.geometry.rotateX(Math.PI / 2);
  return shadow;
}

/**
 * The soft shade a pinned card throws onto the cork, a little below it
 * since the light comes from above, so the lifted bottom edge reads as lifted.
 */
export function cardShadow(width: number, height: number, curl = 0, radius = 0.004) {
  const shadow = onWall(
    contactShadow({
      width,
      depth: height,
      radius,
      spread: 0.008 + curl * 1.5,
      strength: 0.34,
    }),
  );
  shadow.position.y = -0.003 - curl * 0.6;
  return shadow;
}

/** The small dark spot a pushpin's head throws, down and to the right of it. */
export function pinShadow() {
  const shadow = onWall(
    contactShadow({ width: 0.013, depth: 0.013, radius: 0.0065, spread: 0.007, strength: 0.7 }),
  );
  shadow.position.set(0.004, -0.008, 0);
  return shadow;
}
