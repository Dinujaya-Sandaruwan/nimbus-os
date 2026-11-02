import { AdditiveBlending, type BufferAttribute, type Light, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { DESK } from '@/intro/shared/layout';

import { buildDeskLights } from './deskLights';

/** Brightness of the desk strip's vertices at its two ends. */
function ends(mesh: Mesh): { tower: number; far: number } {
  const position = mesh.geometry.getAttribute('position');
  const colour = mesh.geometry.getAttribute('color') as BufferAttribute;
  const result = { tower: 0, far: 0 };
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getX(i) - DESK.maxX) < 1e-4)
      result.tower = Math.max(result.tower, colour.getX(i));
    if (Math.abs(position.getX(i) - DESK.minX) < 1e-4)
      result.far = Math.max(result.far, colour.getX(i));
  }
  return result;
}

describe('the desk lights', () => {
  it('fills the desk strip from the tower outwards', () => {
    const { edge } = buildDeskLights();
    edge.paint(0.3, 1, (_along, out) => out.setRGB(1, 1, 1));
    const part = ends(edge.mesh);
    expect(part.tower).toBeGreaterThan(0.9);
    expect(part.far).toBeLessThan(0.1);
    edge.paint(1, 1, (_along, out) => out.setRGB(1, 1, 1));
    expect(ends(edge.mesh).far).toBeGreaterThan(0.9);
  });

  it('adds no real lights, so the press never changes what the room is shaded with', () => {
    const lights: Light[] = [];
    buildDeskLights().group.traverse((node) => {
      if ('isLight' in node) lights.push(node as Light);
    });
    expect(lights).toEqual([]);
  });

  it('starts its pools of light black but drawn, ready for the press', () => {
    const { group, bias, wash, deskPool, spill } = buildDeskLights();
    for (const pool of [bias, wash, deskPool, spill]) {
      expect(pool.color.getHex()).toBe(0);
      expect(pool.blending).toBe(AdditiveBlending);
      expect(pool.depthWrite).toBe(false);
    }
    group.traverse((node) => expect(node.visible).toBe(true));
  });

  it('fades each pool from its middle to nothing at the rim', () => {
    const { group, bias } = buildDeskLights();
    const pool = group.children.find((node) => (node as Mesh).material === bias) as Mesh;
    const position = pool.geometry.getAttribute('position');
    const colour = pool.geometry.getAttribute('color') as BufferAttribute;
    const reach = Math.max(...Array.from({ length: position.count }, (_, i) => position.getX(i)));
    for (let i = 0; i < position.count; i++) {
      const out = Math.abs(position.getX(i)) / reach;
      if (position.getY(i) === 0 && out === 0) expect(colour.getX(i)).toBeCloseTo(1);
      if (position.getY(i) === 0 && out === 1) expect(colour.getX(i)).toBeCloseTo(0);
    }
  });
});
