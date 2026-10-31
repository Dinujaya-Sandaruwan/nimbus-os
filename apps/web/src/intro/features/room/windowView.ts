import { Group, Mesh, PlaneGeometry } from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import type { Daylight } from '@/intro/shared/render/daylight';

import { buildSkyMaterial } from './windowViewSky';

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
 * What the window looks out on, at night, at dusk or by day: for now the sky
 * alone, drawn at infinity so it holds still as the camera moves.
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

  return {
    group,
    daylight: (t) => {
      sky.daylight(t);
    },
  };
}
