import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  Shape,
  ShapeGeometry,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { makeMesh, markDynamic } from '@/intro/shared/render/meshes';

export const FAN_SIZE = 0.12;
const FAN_DEPTH = 0.025;
const BLADES = 9;

/** One swept blade with a twist, so it reads as a real impeller and not a pinwheel. */
function bladeGeometry(): BufferGeometry {
  const inner = 0.021;
  const outer = 0.054;
  const sweep = 0.62;
  const shape = new Shape();
  const steps = 10;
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
  // Pitch: the leading edge sits forward, the trailing edge back.
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const angle = Math.atan2(position.getY(i), position.getX(i));
    position.setZ(i, (0.3 - angle) * 0.014);
  }
  geometry.computeVertexNormals();
  return geometry;
}

let shared: {
  frame: BufferGeometry;
  blades: BufferGeometry;
  hub: BufferGeometry;
  ring: BufferGeometry;
  frameMaterial: MeshStandardMaterial;
  bladeMaterial: MeshStandardMaterial;
  hubMaterial: MeshStandardMaterial;
} | null = null;

function sharedParts() {
  if (shared) return shared;
  const half = FAN_SIZE / 2;
  const outline = new Shape()
    .moveTo(-half, -half)
    .lineTo(half, -half)
    .lineTo(half, half)
    .lineTo(-half, half)
    .closePath();
  outline.holes.push(new Path().absarc(0, 0, 0.057, 0, Math.PI * 2, true));
  const frame = new ExtrudeGeometry(outline, {
    depth: FAN_DEPTH,
    bevelEnabled: true,
    bevelSize: 0.002,
    bevelThickness: 0.002,
    bevelSegments: 1,
    curveSegments: 28,
  });
  frame.translate(0, 0, -FAN_DEPTH / 2);

  const blade = bladeGeometry();
  const bladeCopies = Array.from({ length: BLADES }, (_, i) =>
    blade.clone().rotateZ((i / BLADES) * Math.PI * 2),
  );
  const blades = mergeGeometries(bladeCopies);
  blade.dispose();
  bladeCopies.forEach((copy) => copy.dispose());

  const hub = new CylinderGeometry(0.021, 0.021, 0.014, 24).rotateX(Math.PI / 2);
  const ring = new TorusGeometry(0.0575, 0.0022, 6, 48);

  shared = {
    frame,
    blades,
    hub,
    ring,
    frameMaterial: new MeshStandardMaterial({ color: '#131417', roughness: 0.55 }),
    // Frosted blades pick up the RGB, like the real thing.
    bladeMaterial: new MeshStandardMaterial({
      color: '#2a2b31',
      roughness: 0.45,
      side: DoubleSide,
    }),
    hubMaterial: new MeshStandardMaterial({ color: '#1b1c20', roughness: 0.35, metalness: 0.4 }),
  };
  return shared;
}

export interface Fan {
  group: Group;
  rotor: Group;
  ring: MeshBasicMaterial;
}

/** 120mm RGB fan facing +z. Spin `rotor.rotation.z`, colour `ring.color`. */
export function createFan(): Fan {
  const parts = sharedParts();
  const group = new Group();
  group.add(makeMesh(parts.frame, parts.frameMaterial, { castShadow: false }));

  const rotor = markDynamic(new Group());
  rotor.add(makeMesh(parts.blades, parts.bladeMaterial, { castShadow: false }));
  rotor.add(makeMesh(parts.hub, parts.hubMaterial, { castShadow: false }));
  group.add(rotor);

  const ring = new MeshBasicMaterial({ color: new Color('#050507') });
  const front = makeMesh(parts.ring, ring, { castShadow: false, receiveShadow: false });
  front.position.z = FAN_DEPTH / 2 + 0.001;
  const back = makeMesh(parts.ring, ring, { castShadow: false, receiveShadow: false });
  back.position.z = -FAN_DEPTH / 2 - 0.001;
  group.add(front, back);
  return { group, rotor, ring };
}
