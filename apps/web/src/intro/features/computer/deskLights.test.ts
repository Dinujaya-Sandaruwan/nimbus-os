import { type BufferAttribute, type Mesh } from 'three';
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

  it('starts with its lights off', () => {
    const { bias, wash } = buildDeskLights();
    expect(bias.intensity).toBe(0);
    expect(wash.intensity).toBe(0);
  });
});
