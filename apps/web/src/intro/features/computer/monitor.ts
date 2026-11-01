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

import { MONITOR } from '@/intro/shared/layout';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { type NoteColor, stickyNoteTexture } from '@/intro/shared/textures/stickyNote';

import { buildMonitorStand } from './monitorStand';
import { screenSplashTexture } from './screenSplash';
import { markLive } from '@/intro/shared/render/materials';

const SIDE_BEZEL = 0.008;
const CHIN = 0.022;

/** The maker's name printed in light grey, widely spaced, as on a monitor chin. */
function logoTexture() {
  const { canvas, ctx } = createCanvas(512, 64);
  ctx.fillStyle = '#b4b8bf';
  ctx.font = '600 40px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = '18px';
  ctx.fillText('NIMBUS', 256 + 9, 34);
  return canvasTexture(canvas);
}

/**
 * The webcam's hinged clip, built round the monitor's top edge with `y = 0`
 * on its top and `z = 0` on its front: a saddle across the top, a lip hooked
 * over the front of the bezel, and a back leg swung down from a pinned hinge
 * so its rubber foot presses on the back of the panel.
 */
function webcamClip(housing: MeshStandardMaterial) {
  const clip = new Group();
  const width = 0.036;
  const back = -0.0205;
  const rubber = new MeshStandardMaterial({ color: '#141416', roughness: 0.95 });
  const pin = new MeshStandardMaterial({ color: '#7d8188', roughness: 0.5, metalness: 0.4 });
  clip.add(place(box(width, 0.003, 0.0215, housing, { radius: 0.001 }), 0, 0.0015, -0.0103));
  clip.add(place(box(width, 0.0068, 0.0018, housing, { radius: 0.0007 }), 0, -0.0019, 0.0012));
  // The rear hinge: three knuckles round a steel pin, the outer two on the
  // saddle and the middle one on the leg.
  const knuckle = (length: number, offset: number) =>
    place(
      makeMesh(new CylinderGeometry(0.0026, 0.0026, length, 18).rotateZ(Math.PI / 2), housing),
      offset,
      0.0004,
      back - 0.0019,
    );
  clip.add(knuckle(0.0105, -0.0127), knuckle(0.0135, 0), knuckle(0.0105, 0.0127));
  clip.add(
    place(
      makeMesh(new CylinderGeometry(0.0009, 0.0009, width + 0.001, 10).rotateZ(Math.PI / 2), pin, {
        castShadow: false,
      }),
      0,
      0.0004,
      back - 0.0019,
    ),
  );
  // The leg hangs a few degrees off the panel and its foot takes up the gap.
  const leg = new Group();
  leg.position.set(0, 0.0004, back - 0.0019);
  leg.rotation.x = 0.06;
  leg.add(place(box(0.032, 0.05, 0.0026, housing, { radius: 0.001 }), 0, -0.026, 0));
  leg.add(place(box(0.03, 0.007, 0.0032, rubber, { radius: 0.0008 }), 0, -0.046, 0.0029));
  clip.add(leg);
  return clip;
}

/**
 * Webcam clipped over the top edge: a rounded body with a glass lens in a
 * ringed bezel, a privacy shutter pushed aside, a status LED, rocking on a
 * tilt hinge over the clip that grips the bezel.
 */
function buildWebcam(housing: MeshStandardMaterial, x: number, top: number, z: number) {
  const cam = new Group();
  const face = 0.0122;
  cam.add(box(0.072, 0.022, 0.024, housing, { radius: 0.008, segments: 4 }));
  // Gloss black front window over the lens and sensor.
  cam.add(
    place(
      box(
        0.05,
        0.0145,
        0.0008,
        new MeshPhysicalMaterial({ color: '#050608', roughness: 0.08, clearcoat: 1 }),
        { castShadow: false, radius: 0.0003 },
      ),
      0,
      0,
      face - 0.0002,
    ),
  );
  const ring = makeMesh(
    new CylinderGeometry(0.0062, 0.0062, 0.0012, 28).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ color: '#2b2e34', roughness: 0.3, metalness: 0.8 }),
    { castShadow: false },
  );
  ring.position.z = face + 0.0004;
  cam.add(ring);
  const lens = makeMesh(
    new SphereGeometry(0.0045, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
    new MeshPhysicalMaterial({
      color: '#0b1020',
      roughness: 0.02,
      metalness: 0.2,
      clearcoat: 1,
      iridescence: 0.6,
      iridescenceIOR: 1.6,
    }),
    { castShadow: false },
  );
  lens.scale.z = 0.35;
  lens.position.z = face + 0.0008;
  cam.add(lens);
  // Status LED (off) and the privacy shutter's thumb tab on the top.
  cam.add(
    place(
      makeMesh(
        new SphereGeometry(0.0009, 8, 6),
        new MeshStandardMaterial({ color: '#4a4e55', roughness: 0.2 }),
        { castShadow: false },
      ),
      0.014,
      0,
      face + 0.0002,
    ),
  );
  cam.add(place(box(0.012, 0.002, 0.006, housing, { radius: 0.0008 }), -0.016, 0.0115, 0.006));
  // The tilt hinge the body rocks on, standing it off the clip's saddle.
  cam.add(
    place(
      makeMesh(new CylinderGeometry(0.0028, 0.0028, 0.022, 20).rotateZ(Math.PI / 2), housing),
      0,
      -0.013,
      -0.0065,
    ),
  );
  // Nodded a touch down at the desk, as a webcam usually sits.
  cam.rotation.x = 0.05;
  const webcam = new Group();
  webcam.add(place(cam, x, top + 0.0185, z - 0.004), place(webcamClip(housing), x, top, z));
  return webcam;
}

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

  group.add(buildMonitorStand());

  // Cover glass: gloss black over the whole face down to the chin, so the
  // panel's unlit border reads as a deeper, shinier black than the matte chin.
  const cover = new MeshPhysicalMaterial({
    color: '#08090b',
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.2,
  });
  const glassBottom = y - sh / 2 - 0.0035;
  const glassTop = y + sh / 2 + SIDE_BEZEL - 0.0012;
  group.add(
    place(
      makeMesh(new PlaneGeometry(sw + SIDE_BEZEL * 2 - 0.0024, glassTop - glassBottom), cover, {
        castShadow: false,
      }),
      x,
      (glassTop + glassBottom) / 2,
      z + 0.0002,
    ),
  );

  // Matte anti-glare panel, switched off: dark grey with a soft sheen of the
  // room, a shade lighter than the bezel round it. It fades to black on power-on.
  const screen = markLive(
    new MeshPhysicalMaterial({
      color: '#1b1d22',
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.45,
      // Anti-glare coating: a lamp shows as a broad smear, not a sharp point.
      clearcoatRoughness: 0.55,
      // Dark until the PC posts; then the firmware splash glows through.
      emissive: new Color('#000000'),
      emissiveMap: screenSplashTexture(),
      // Low, or the lamp glares across it as the camera closes in.
      envMapIntensity: 1.4,
    }),
  );
  group.add(
    place(makeMesh(new PlaneGeometry(sw, sh), screen, { castShadow: false }), x, y, z + 0.0006),
  );

  // The matte chin below the glass: printed maker mark in the middle, a pin
  // of a standby LED at the right, and the menu joystick tucked underneath.
  const chinY = y - sh / 2 - (CHIN + 0.0035) / 2;
  const standby = markLive(
    new MeshBasicMaterial({ color: new Color('#ff8a1f').multiplyScalar(3) }),
  );
  const led = makeMesh(new SphereGeometry(0.0013, 10, 8), standby, { castShadow: false });
  led.scale.z = 0.4;
  group.add(place(led, x + sw / 2 - 0.018, chinY, z - 0.0002));
  group.add(
    place(
      makeMesh(
        new PlaneGeometry(0.05, 0.00625),
        new MeshStandardMaterial({
          map: logoTexture(),
          transparent: true,
          roughness: 0.35,
          metalness: 0.7,
        }),
        { castShadow: false },
      ),
      x,
      chinY,
      z - 0.0002,
    ),
  );
  const joystick = makeMesh(
    new CylinderGeometry(0.0028, 0.0032, 0.005, 16),
    new MeshStandardMaterial({ color: '#1c1d21', roughness: 0.6 }),
    { castShadow: false },
  );
  group.add(place(joystick, x + sw / 2 - 0.06, y - sh / 2 - CHIN - 0.0025, z - 0.012));

  group.add(buildWebcam(housing, x, y + sh / 2 + SIDE_BEZEL, z));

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
