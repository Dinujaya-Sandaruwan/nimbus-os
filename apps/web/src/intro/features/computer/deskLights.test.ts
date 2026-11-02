import { AdditiveBlending, type BufferAttribute, type Light, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { buildDeskLights } from './deskLights';

describe('the desk lights', () => {
  it("puts no lights on the desk itself, only pools on the wall and the panel's spill", () => {
    const lights = buildDeskLights();
    expect(lights.group.children).toHaveLength(3);
    expect(Object.keys(lights).sort()).toEqual(['bias', 'group', 'spill', 'wash']);
  });

  it('adds no real lights, so the press never changes what the room is shaded with', () => {
    const lights: Light[] = [];
    buildDeskLights().group.traverse((node) => {
      if ('isLight' in node) lights.push(node as Light);
    });
    expect(lights).toEqual([]);
  });

  it('starts its pools of light black but drawn, ready for the press', () => {
    const { group, bias, wash, spill } = buildDeskLights();
    for (const pool of [bias, wash, spill]) {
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
