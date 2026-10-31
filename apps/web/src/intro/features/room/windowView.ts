import { Group, Mesh, PlaneGeometry } from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import type { Daylight } from '@/intro/shared/render/daylight';

import { layerMaterial } from './windowViewLayer';
import { buildSkyMaterial } from './windowViewSky';
import { SKYLINE, skylineTextures } from './windowViewSkyline';
import { STREET, streetTextures } from './windowViewStreet';
import { TREES, treeTextures } from './windowViewTrees';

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

  // Far offices and towers, half lost in the air between.
  const skylineMaps = skylineTextures();
  const skyline = layerMaterial(skylineMaps.albedo, skylineMaps.lights, {
    low: { night: '#1c2232', evening: '#3e3848', day: '#b4bccc' },
    high: { night: '#252c40', evening: '#524450', day: '#dfe4ec' },
    band: [0.2, 0.7],
    haze: { night: '#1c2438', evening: '#a87c86', day: '#b4c8de' },
    hazeAmount: { night: 0.45, evening: 0.38, day: 0.55 },
    litShare: { night: 0.28, evening: 0.2, day: 0 },
    lightLevel: { night: 0.5, evening: 0.4, day: 0 },
  });
  group.add(plane(skyline.material, SKYLINE, -9));

  const streetMaps = streetTextures();
  const street = layerMaterial(streetMaps.albedo, streetMaps.lights, {
    low: { night: '#1a1f2c', evening: '#2a2634', day: '#6e7074' },
    high: { night: '#262c3c', evening: '#40343e', day: '#a09e98' },
    band: [0.3, 0.6],
    haze: { night: '#141a2a', evening: '#b07c78', day: '#b8c8d8' },
    hazeAmount: { night: 0.12, evening: 0.1, day: 0.1 },
    litShare: { night: 0.32, evening: 0.16, day: 0 },
    lightLevel: { night: 0.75, evening: 0.7, day: 0 },
  });
  group.add(plane(street.material, STREET, -8));

  // Street trees just below the window, the nearest layer.
  const treeMaps = treeTextures();
  const trees = layerMaterial(treeMaps.albedo, treeMaps.lights, {
    low: { night: '#101418', evening: '#1e1e26', day: '#545a50' },
    high: { night: '#161a22', evening: '#36303a', day: '#a0a090' },
    band: [0.55, 0.82],
    haze: { night: '#141a2a', evening: '#b07c78', day: '#b8c8d8' },
    hazeAmount: { night: 0.04, evening: 0.04, day: 0.04 },
    litShare: { night: 0.1, evening: 0.1, day: 0 },
    lightLevel: { night: 0.5, evening: 0.35, day: 0 },
  });
  group.add(plane(trees.material, TREES, -7));

  return {
    group,
    daylight: (t) => {
      sky.daylight(t);
      skyline.daylight(t);
      street.daylight(t);
      trees.daylight(t);
    },
  };
}
