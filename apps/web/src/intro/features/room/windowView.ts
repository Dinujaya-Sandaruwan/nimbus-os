import { Group, Mesh, PlaneGeometry } from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import type { Daylight } from '@/intro/shared/render/daylight';

import { layerMaterial } from './windowViewLayer';
import { buildSkyMaterial } from './windowViewSky';
import { STREET, streetTextures } from './windowViewStreet';

/** A flat layer of the view, standing `distance` beyond the window wall and facing in. */
function plane(
  material: Mesh['material'],
  size: { distance: number; width: number; height: number; bottom: number },
  order: number,
): Mesh {
  const mesh = new Mesh(new PlaneGeometry(size.width, size.height), material);
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(ROOM.minX - size.distance, size.bottom + size.height / 2, WINDOW.z);
  // Drawn far to near, before the window glass.
  mesh.renderOrder = order;
  return mesh;
}

/**
 * What the window looks out on, at night, at dusk or by day: the flats
 * across the street in front of the sky. Each sits at its own depth, so the
 * view shifts believably as the camera moves.
 */
export function buildWindowView(): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'window-view';

  // The sky is drawn from the direction looked in, so this plane only has to
  // be far, inside the camera's far plane, and wide enough to fill the window.
  const sky = buildSkyMaterial();
  const skyMesh = plane(sky.material, { distance: 25, width: 64, height: 32, bottom: -6 }, -10);
  skyMesh.onBeforeRender = () => sky.tick(performance.now() / 1000);
  group.add(skyMesh);

  const streetMaps = streetTextures();
  const street = layerMaterial(streetMaps.albedo, streetMaps.lights, {
    low: { night: '#1a1f2c', evening: '#5a4a52', day: '#c4c6c8' },
    high: { night: '#262c3c', evening: '#9a7470', day: '#f2f0ea' },
    band: [0.3, 0.6],
    haze: { night: '#141a2a', evening: '#c88a7a', day: '#b8c8d8' },
    hazeAmount: { night: 0.12, evening: 0.12, day: 0.1 },
    litShare: { night: 0.32, evening: 0.16, day: 0 },
    lightLevel: { night: 0.75, evening: 0.7, day: 0 },
  });
  group.add(plane(street.material, STREET, -8));

  return {
    group,
    daylight: (t) => {
      sky.daylight(t);
      street.daylight(t);
    },
  };
}
