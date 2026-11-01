import {
  BoxGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Texture,
} from 'three';
import { describe, expect, it } from 'vitest';

import { chooseMirrored, MIRROR_LAYER } from './mirrorLayer';

const box = (size: number, material: Material = new MeshStandardMaterial()): Mesh =>
  new Mesh(new BoxGeometry(size, size, size), material);

describe('chooseMirrored', () => {
  it('mirrors lights, big meshes and glowing ones, not small dull ones', () => {
    const light = new PointLight();
    const wall = box(2);
    const screw = box(0.01);
    const led = box(0.01, new MeshStandardMaterial({ emissive: '#0f0' }));
    const bulb = box(0.01, new MeshBasicMaterial());
    const root = new Group().add(light, wall, screw, led, bulb);
    expect(chooseMirrored(root)).toEqual({ shown: 3, left: 1 });
    for (const object of [root, light, wall, led, bulb]) {
      expect(object.layers.isEnabled(MIRROR_LAYER)).toBe(true);
    }
    expect(screw.layers.isEnabled(MIRROR_LAYER)).toBe(false);
    // Layer 0 still draws everything.
    expect(screw.layers.isEnabled(0)).toBe(true);
  });

  it('mirrors textured meshes from a smaller size than plain ones', () => {
    const label = box(0.05, new MeshStandardMaterial({ map: new Texture() }));
    const knob = box(0.05);
    chooseMirrored(new Group().add(label, knob));
    expect(label.layers.isEnabled(MIRROR_LAYER)).toBe(true);
    expect(knob.layers.isEnabled(MIRROR_LAYER)).toBe(false);
  });

  it('measures meshes in the world, scale and all', () => {
    const small = box(0.05);
    const parent = new Group().add(small);
    parent.scale.setScalar(10);
    chooseMirrored(new Group().add(parent));
    expect(small.layers.isEnabled(MIRROR_LAYER)).toBe(true);
  });

  it('leaves objects off layer 0 out', () => {
    const standIn = box(2);
    standIn.layers.set(30);
    chooseMirrored(new Group().add(standIn));
    expect(standIn.layers.isEnabled(MIRROR_LAYER)).toBe(false);
  });
});
