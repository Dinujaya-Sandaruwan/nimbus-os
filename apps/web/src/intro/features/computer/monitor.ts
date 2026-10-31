import {
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from 'three';

import { DESK, MONITOR } from '@/intro/shared/layout';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { type NoteColor, stickyNoteTexture } from '@/intro/shared/textures/stickyNote';

const SIDE_BEZEL = 0.008;
const CHIN = 0.022;

function stickyNote(lines: string[], color: NoteColor, seed: number) {
  const geometry = new PlaneGeometry(0.068, 0.068, 4, 4);
  // The free bottom edge curls away from the bezel.
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const t = (0.034 - position.getY(i)) / 0.068;
    position.setZ(i, t * t * 0.008);
  }
  geometry.computeVertexNormals();
  return makeMesh(
    geometry,
    new MeshStandardMaterial({
      map: stickyNoteTexture(lines, color, seed),
      roughness: 0.85,
      side: DoubleSide,
    }),
    { castShadow: false },
  );
}

export interface Monitor {
  group: Group;
  screen: MeshPhysicalMaterial;
  standby: MeshBasicMaterial;
  /** Centre of the visible screen and its outward normal, in world space. */
  screenCenter: Vector3;
  screenNormal: Vector3;
  screenSize: { width: number; height: number };
}

/** 27-inch monitor with thin bezels; the panel stays black the whole intro. */
export function buildMonitor(): Monitor {
  const group = new Group();
  group.name = 'monitor';
  const { x, y, z, screenWidth: sw, screenHeight: sh } = MONITOR;
  const housing = new MeshStandardMaterial({ color: '#2a2c32', roughness: 0.55, metalness: 0.2 });

  const height = sh + SIDE_BEZEL + CHIN;
  group.add(
    place(
      box(sw + SIDE_BEZEL * 2, height, 0.02, housing, { radius: 0.004 }),
      x,
      y - (CHIN - SIDE_BEZEL) / 2,
      z - 0.0105,
    ),
  );
  group.add(
    place(box(0.42, 0.24, 0.04, housing, { radius: 0.02, segments: 3 }), x, y - 0.02, z - 0.035),
  );

  // Stand: neck down to a flat foot.
  const aluminium = new MeshStandardMaterial({ color: '#6f747c', roughness: 0.55, metalness: 0.8 });
  const neckTop = y - 0.03;
  const neckHeight = neckTop - DESK.topY;
  group.add(
    place(
      box(0.055, neckHeight, 0.018, aluminium, { radius: 0.005 }),
      x,
      DESK.topY + neckHeight / 2,
      z - 0.065,
    ),
  );
  group.add(
    place(box(0.26, 0.009, 0.19, aluminium, { radius: 0.004 }), x, DESK.topY + 0.0045, z - 0.01),
  );

  // Matte anti-glare panel, switched off: dark grey with a soft sheen of the
  // room, a shade lighter than the bezel round it. It fades to black on power-on.
  const screen = new MeshPhysicalMaterial({
    color: '#1b1d22',
    roughness: 0.42,
    metalness: 0,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
    emissive: new Color('#000000'),
    // Low, or the lamp glares across it as the camera closes in.
    envMapIntensity: 1.4,
  });
  group.add(
    place(makeMesh(new PlaneGeometry(sw, sh), screen, { castShadow: false }), x, y, z + 0.0006),
  );

  // Standby LED on the chin and a small maker mark.
  const standby = new MeshBasicMaterial({ color: new Color('#ff8a1f').multiplyScalar(3) });
  group.add(
    place(
      makeMesh(new SphereGeometry(0.0022, 10, 8), standby, { castShadow: false }),
      x + sw / 2 - 0.02,
      y - sh / 2 - CHIN / 2 + SIDE_BEZEL / 2,
      z + 0.0005,
    ),
  );
  group.add(
    place(
      box(
        0.03,
        0.0035,
        0.001,
        new MeshStandardMaterial({ color: '#5c616c', metalness: 0.9, roughness: 0.3 }),
        {
          castShadow: false,
        },
      ),
      x,
      y - sh / 2 - CHIN / 2 + SIDE_BEZEL / 2,
      z + 0.0003,
    ),
  );

  // Webcam clipped to the top.
  const cam = new Group();
  cam.add(box(0.07, 0.022, 0.024, housing, { radius: 0.008 }));
  const lens = makeMesh(
    new CylinderGeometry(0.0055, 0.0055, 0.002, 20).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ color: '#05070c', roughness: 0.05, metalness: 0.9 }),
    { castShadow: false },
  );
  lens.position.z = 0.0125;
  cam.add(lens);
  group.add(place(cam, x, y + sh / 2 + SIDE_BEZEL + 0.011, z - 0.006));

  const noteA = stickyNote(['TODO:', 'ship it'], 'yellow', 3);
  noteA.position.set(x - sw / 2 + 0.03, y + sh / 2 - 0.02, z + 0.0015);
  noteA.rotation.z = 0.09;
  const noteB = stickyNote(['--force?', 'NO.'], 'pink', 5);
  noteB.position.set(x + sw / 2 + 0.012, y + 0.06, z + 0.0015);
  noteB.rotation.z = -0.12;
  group.add(noteA, noteB);

  return {
    group,
    screen,
    standby,
    screenCenter: new Vector3(x, y, z + 0.0006),
    screenNormal: new Vector3(0, 0, 1),
    screenSize: { width: sw, height: sh },
  };
}
