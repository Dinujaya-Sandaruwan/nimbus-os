import {
  CylinderGeometry,
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';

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

/** A flat card with a slight bow so light rakes across it. */
export function card(width: number, height: number, material: MeshStandardMaterial, bow = 0.004) {
  const geometry = new PlaneGeometry(width, height, 6, 6);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) / width;
    const v = position.getY(i) / height;
    position.setZ(i, (1 - 4 * u * u) * bow * 0.5 + Math.max(0, -v) * bow);
  }
  geometry.computeVertexNormals();
  return makeMesh(geometry, material, { castShadow: false });
}
