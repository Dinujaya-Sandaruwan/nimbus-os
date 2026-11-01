import {
  Color,
  DoubleSide,
  Group,
  LatheGeometry,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';

import { makeMesh, markDynamic } from '@/intro/shared/render/meshes';

import { type Batch } from './batch';
import { extrude, plateShape } from './shapes';
import { type TowerMaterials } from './towerMaterials';
import { BEZEL, D, FRONT_BAND, H } from './towerSpec';

/** Row of front I/O on the top panel, just behind the bezel. */
const ROW_Z = D / 2 - BEZEL - 0.026;
const INSERT_Y = H + 0.0007;
/** Flat on the top: drawn in (x, -z), extruded up. */
const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0];

export interface FrontIo {
  group: Group;
  button: Mesh;
  ring: MeshBasicMaterial;
  hotspot: Mesh;
}

/** A port opening: a black void inside a thin plated shell, with its tongue. */
function port(
  batch: Batch,
  m: TowerMaterials,
  x: number,
  width: number,
  depth: number,
  radius: number,
  tongue: [number, number] | null,
): void {
  const y = INSERT_Y + 0.0007;
  batch.box(m.rubber, width, 0.0008, depth, x, y - 0.0002, ROW_Z, {
    radius: Math.min(radius, 0.0004),
  });
  const shell = plateShape(width + 0.0011, depth + 0.0011, radius + 0.0005, [
    { x: 0, y: 0, width, height: depth, radius },
  ]);
  batch.add(m.nickel, extrude(shell, 0.0007), x, y, ROW_Z, FLAT);
  if (tongue) batch.box(m.cover, tongue[0], 0.0005, tongue[1], x, y + 0.0001, ROW_Z - depth * 0.14);
}

/**
 * The top I/O: USB-C, two USB-A, a headset jack and a reset pin set in a
 * black insert on the roof. The power button is on the front, in the solid
 * band above the mesh, facing the room: its frame's local +z points out of
 * the front, so the press animation moves it along z.
 */
export function buildFrontIo(batch: Batch, m: TowerMaterials): FrontIo {
  const group = new Group();
  // Insert set into the top panel.
  batch.box(m.abs, 0.1, 0.0014, 0.026, 0.011, H + 0.0001, ROW_Z, { radius: 0.0006 });

  // USB-C, USB-A x2, 3.5mm jack, reset pin.
  port(batch, m, -0.028, 0.0089, 0.0032, 0.0016, [0.0066, 0.0007]);
  port(batch, m, -0.008, 0.0134, 0.0058, 0.0004, [0.0112, 0.0019]);
  port(batch, m, 0.0128, 0.0134, 0.0058, 0.0004, [0.0112, 0.0019]);
  batch.cylinder(m.nickel, 0.0034, 0.0007, 'y', 0.034, INSERT_Y + 0.0007, ROW_Z, { segments: 20 });
  batch.cylinder(m.rubber, 0.0024, 0.0009, 'y', 0.034, INSERT_Y + 0.0008, ROW_Z, { segments: 16 });
  batch.cylinder(m.rubber, 0.0011, 0.0009, 'y', 0.05, INSERT_Y + 0.0006, ROW_Z, { segments: 10 });
  batch.cylinder(m.edge, 0.0018, 0.0004, 'y', 0.05, INSERT_Y + 0.0002, ROW_Z, { segments: 14 });

  const pivot = new Group();
  pivot.position.set(0, FRONT_BAND.buttonY, D / 2);
  group.add(pivot);

  // Black collar round the button, holding the light pipe, a little proud of the bezel.
  batch.cylinder(m.abs, 0.0148, 0.0014, 'z', 0, FRONT_BAND.buttonY, D / 2 + 0.0003, {
    segments: 48,
  });
  // The light pipe: a frosted ring 3 mm wide round the 18 mm cap, standing
  // 2.6 mm proud of the collar and nearly flush with the cap, so its face and
  // outer wall both show from across the room. Unlit, so it reads the same
  // by day as at night; index.ts sets its brightness.
  const ring = new MeshBasicMaterial({ color: new Color('#9fd8ff'), side: DoubleSide });
  const pipeProfile = [
    new Vector2(0.0095, 0.0008),
    new Vector2(0.0095, 0.0034),
    new Vector2(0.0122, 0.0034),
    new Vector2(0.0126, 0.003),
    new Vector2(0.0126, 0.0008),
  ];
  const pipe = makeMesh(new LatheGeometry(pipeProfile, 56).rotateX(Math.PI / 2), ring, {
    castShadow: false,
    receiveShadow: false,
  });
  pivot.add(pipe);

  // Machined aluminium cap, 18 mm across, with a chamfered rim; lathe profile, axis along z.
  const profile = [
    new Vector2(0, 0.0035),
    new Vector2(0.0081, 0.0035),
    new Vector2(0.009, 0.0027),
    new Vector2(0.009, -0.0035),
    new Vector2(0, -0.0035),
  ];
  const cap = new LatheGeometry(profile, 48).rotateX(Math.PI / 2);
  const button = markDynamic(
    makeMesh(cap, new MeshStandardMaterial({ color: '#b4b8bf', roughness: 0.26, metalness: 1 }), {
      castShadow: false,
    }),
  );
  button.position.z = 0.0004;
  // Power glyph, laser-etched dark into the cap.
  const glyph = new MeshBasicMaterial({ color: new Color('#16181c') });
  const arc = makeMesh(new TorusGeometry(0.0039, 0.0006, 6, 28, Math.PI * 1.6), glyph, {
    castShadow: false,
  });
  arc.rotation.z = Math.PI / 2 + Math.PI * 0.2;
  arc.position.z = 0.00352;
  const stem = glyphStroke(glyph);
  stem.position.set(0, 0.0027, 0.00352);
  button.add(arc, stem);
  pivot.add(button);

  // Invisible, generous target so the button is easy to hit.
  const hotspot = makeMesh(
    new SphereGeometry(0.055, 12, 8),
    new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    { castShadow: false, receiveShadow: false },
  );
  hotspot.position.copy(button.position);
  pivot.add(hotspot);
  return { group, button, ring, hotspot };
}

/** The vertical stroke of the power glyph. */
function glyphStroke(material: MeshBasicMaterial): Mesh {
  const shape = plateShape(0.0012, 0.0044, 0.0006);
  return makeMesh(extrude(shape, 0.0002), material, { castShadow: false });
}
