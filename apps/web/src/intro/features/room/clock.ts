import {
  CircleGeometry,
  CylinderGeometry,
  Frustum,
  Group,
  Matrix4,
  MeshStandardMaterial,
  type PerspectiveCamera,
  Sphere,
  TorusGeometry,
  Vector3,
} from 'three';

import { CLOCK, ROOM } from '@/intro/shared/layout';
import { glass, metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, markDynamic, place } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

/** Cream dial with hour marks and numerals, drawn once. */
function dialTexture() {
  const size = 512;
  const { canvas, ctx } = createCanvas(size);
  const c = size / 2;
  ctx.fillStyle = '#ece6d8';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#26272c';
  ctx.fillStyle = '#26272c';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    const r0 = c * (major ? 0.8 : 0.86);
    ctx.lineWidth = major ? 9 : 3;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0);
    ctx.lineTo(c + Math.sin(a) * c * 0.92, c - Math.cos(a) * c * 0.92);
    ctx.stroke();
  }
  ctx.font = '600 52px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let h = 1; h <= 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    ctx.fillText(String(h), c + Math.sin(a) * c * 0.64, c - Math.cos(a) * c * 0.64);
  }
  return canvasTexture(canvas);
}

/**
 * A plain station-style wall clock above the monitor. It keeps the visitor's
 * own time, with a sweeping second hand, so the room feels lived in now.
 */
export function buildClock() {
  const group = new Group();
  group.name = 'clock';
  const r = CLOCK.radius;
  const z = ROOM.backZ;

  const rim = metal('#1d1e22', 0.4);
  const ring = makeMesh(new TorusGeometry(r, 0.012, 12, 64), rim);
  ring.position.set(0, 0, 0.035);
  group.add(ring);
  const body = makeMesh(new CylinderGeometry(r, r, 0.035, 64), plastic('#1d1e22', 0.5));
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.0175;
  group.add(body);

  // A flat disc maps the canvas upright, so 12 sits at the top as drawn.
  const dial = makeMesh(
    new CircleGeometry(r - 0.006, 64),
    new MeshStandardMaterial({ map: dialTexture(), roughness: 0.7 }),
    { castShadow: false },
  );
  dial.position.z = 0.036;
  group.add(dial);

  const hand = (length: number, width: number, color: string, depth: number) => {
    const pivot = markDynamic(new Group());
    pivot.position.z = depth;
    pivot.add(
      place(
        box(width, length, 0.002, plastic(color, 0.4), { castShadow: false }),
        0,
        length / 2 - length * 0.15,
        0,
      ),
    );
    group.add(pivot);
    return pivot;
  };
  const hours = hand(r * 0.55, 0.012, '#1a1b1f', 0.039);
  const minutes = hand(r * 0.82, 0.008, '#1a1b1f', 0.042);
  const secondsLength = r * 0.88;
  const seconds = hand(secondsLength, 0.0025, '#b3262c', 0.045);
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.006, 0.006, 0.01, 16), plastic('#b3262c'), {
        castShadow: false,
      }),
      0,
      0,
      0.046,
      [Math.PI / 2, 0, 0],
    ),
  );

  const cover = makeMesh(new CylinderGeometry(r, r, 0.002, 64), glass('#dfe6ee', 0.08), {
    castShadow: false,
    receiveShadow: false,
  });
  cover.rotation.x = Math.PI / 2;
  cover.position.z = 0.05;
  group.add(cover);

  group.position.set(CLOCK.x, CLOCK.y, z);

  // Scratch for `secondHandPixels`: the clock face and rim, in world space.
  const bounds = new Sphere(new Vector3(CLOCK.x, CLOCK.y, z + 0.025), r + 0.02);
  const view = new Matrix4();
  const frustum = new Frustum();
  const centre = new Vector3();

  return {
    group,
    /**
     * Sets the hands to `now`: the visitor's time, or one matching the light shown.
     * The second hand ticks once a second, like a quartz movement, so a room
     * at rest only needs drawing once a second.
     */
    update(now: Date): void {
      const s = now.getSeconds();
      const m = now.getMinutes() + s / 60;
      const h = (now.getHours() % 12) + m / 60;
      // Hands point up at zero and turn clockwise as seen from the room.
      seconds.rotation.z = -(s / 60) * Math.PI * 2;
      minutes.rotation.z = -(m / 60) * Math.PI * 2;
      hours.rotation.z = -(h / 12) * Math.PI * 2;
    },
    /**
     * How long the second hand looks on screen, in CSS pixels, seen through
     * `camera` on a canvas `height` CSS pixels tall; 0 when the clock is
     * out of view. Measured face-on, so a clock seen at an angle counts as a
     * little longer than it looks, never shorter.
     */
    secondHandPixels(camera: PerspectiveCamera, height: number): number {
      camera.updateMatrixWorld();
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(view);
      if (!frustum.intersectsSphere(bounds)) return 0;
      const depth = -centre.copy(bounds.center).applyMatrix4(camera.matrixWorldInverse).z;
      if (depth <= camera.near) return Infinity;
      // projectionMatrix[5] is 1 / tan(fov / 2), with the zoom folded in.
      return ((secondsLength * camera.projectionMatrix.elements[5]) / depth) * (height / 2);
    },
  };
}
