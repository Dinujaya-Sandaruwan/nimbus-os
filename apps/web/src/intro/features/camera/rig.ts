import { MathUtils, type PerspectiveCamera, Vector2, Vector3 } from 'three';

import { ease, type Tweens } from '@/intro/shared/anim/tweens';
import { DESK, HERO_POINTS, ROOM } from '@/intro/shared/layout';

import { listenForLook } from './look';

export interface Pose {
  position: Vector3;
  target: Vector3;
  fov: number;
}

/** A flat rectangle the camera can frame (the monitor, the notice). */
export interface Surface {
  center: Vector3;
  normal: Vector3;
  width: number;
  height: number;
}

const MAX_FOV = 72;
const BASE_FOV = 45;
/** The resting camera stays clear of the bed and nightstand by the front wall. */
const MAX_DISTANCE = ROOM.frontZ - 0.6 - ROOM.backZ;
/** Share of the half-frame the heroes may fill; the rest leaves room for the lean. */
const FRAME_MARGIN = 0.86;

/** Where the camera may stand while looking around: clear of the walls, the desk and the bed. */
const CAMERA_BOX = {
  min: new Vector3(ROOM.minX + 0.3, 0.9, DESK.frontZ + 0.2),
  max: new Vector3(ROOM.maxX - 0.3, ROOM.ceilingY - 0.2, ROOM.frontZ - 0.35),
};
/** The orbit centre sits this far into the room, so turning round shows the far side. */
const PIVOT_Z = 0.15;
const PITCH_MIN = -0.7;
const PITCH_MAX = 0.55;
const ZOOM_MIN = 0.35;

interface Shot {
  x: number;
  y: number;
  z: number;
}

/**
 * The closest straight-on camera that keeps every hero point in frame, or
 * null when even the back of the room is too close. `force` returns the
 * furthest spot anyway.
 */
function fitHeroes(aspect: number, fov: number, force: true): Shot;
function fitHeroes(aspect: number, fov: number, force?: false): Shot | null;
function fitHeroes(aspect: number, fov: number, force = false): Shot | null {
  const tan = Math.tan(MathUtils.degToRad(fov / 2)) * FRAME_MARGIN;
  const bounds = (z: number) => {
    let x0 = -Infinity;
    let x1 = Infinity;
    let y0 = -Infinity;
    let y1 = Infinity;
    for (const [px, py, pz] of HERO_POINTS) {
      const half = (z - pz) * tan;
      x0 = Math.max(x0, px - half * aspect);
      x1 = Math.min(x1, px + half * aspect);
      y0 = Math.max(y0, py - half);
      y1 = Math.min(y1, py + half);
    }
    return { x0, x1, y0, y1, fits: x0 <= x1 && y0 <= y1 };
  };
  const far = ROOM.backZ + MAX_DISTANCE;
  if (!force && !bounds(far).fits) return null;
  let near = ROOM.backZ + 0.8;
  let z = far;
  for (let i = 0; i < 24; i++) {
    const mid = (near + z) / 2;
    if (bounds(mid).fits) z = mid;
    else near = mid;
  }
  const b = bounds(z);
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z };
}

/** Distance from `from` along `dir` to the edge of the camera box. */
function reachInBox(from: Vector3, dir: Vector3): number {
  let t = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const v = dir[axis];
    if (v > 1e-6) t = Math.min(t, (CAMERA_BOX.max[axis] - from[axis]) / v);
    else if (v < -1e-6) t = Math.min(t, (CAMERA_BOX.min[axis] - from[axis]) / v);
  }
  return Math.max(0, t);
}

/** Which way a pose faces, as yaw (0 = towards the back wall) and pitch, and how far it looks. */
function heading(pose: Pose) {
  const d = pose.target.clone().sub(pose.position);
  const distance = Math.max(d.length(), 1e-3);
  d.divideScalar(distance);
  return { yaw: Math.atan2(d.x, -d.z), pitch: Math.asin(MathUtils.clamp(d.y, -1, 1)), distance };
}

interface Look {
  yaw: number;
  pitch: number;
  zoom: number;
}

export interface CameraRigOptions {
  /** The first time the visitor drags, scrolls or uses the arrow keys. */
  onFirstLook?: () => void;
}

/**
 * Owns the camera. At rest it frames the wall for the current aspect ratio,
 * leans a little towards the pointer and breathes. Dragging orbits it round
 * a point in the middle of the room so every wall can be seen, kept inside
 * the room; `flyTo` hands it over to a scripted move from wherever it is.
 */
export function createCameraRig(
  camera: PerspectiveCamera,
  element: HTMLElement,
  options: CameraRigOptions = {},
) {
  const base: Pose = { position: new Vector3(), target: new Vector3(), fov: BASE_FOV };
  const current: Pose = { position: new Vector3(), target: new Vector3(), fov: BASE_FOV };
  /** The resting pose as an orbit: its angles, centre and radius. */
  const rest = { yaw: 0, pitch: 0, pivot: new Vector3(), reach: 1 };
  /** Where the visitor has turned to, and where the view has got to so far. */
  const look: Look = { yaw: 0, pitch: 0, zoom: 1 };
  const view: Look = { ...look };
  const pointer = new Vector2();
  const lean = new Vector2();
  const dir = new Vector3();
  const back = new Vector3();
  let mode: 'room' | 'flying' | 'held' = 'room';
  let aspect = 1;

  const clampPitch = (offset: number): number =>
    MathUtils.clamp(rest.pitch + offset, PITCH_MIN, PITCH_MAX) - rest.pitch;

  function frame(width: number, height: number): void {
    aspect = width / Math.max(height, 1);
    let fov = BASE_FOV;
    let shot = fitHeroes(aspect, fov);
    // Tall screens run out of room before the heroes fit, so widen the lens.
    while (!shot && fov < MAX_FOV) {
      fov = Math.min(MAX_FOV, fov + 3);
      shot = fitHeroes(aspect, fov);
    }
    shot ??= fitHeroes(aspect, fov, true);
    // Slightly above the centre of interest, looking a touch down at the desk.
    base.position.set(shot.x - 0.1, shot.y + 0.14, shot.z);
    base.target.set(shot.x, shot.y - 0.02, ROOM.backZ);
    base.fov = fov;

    dir.subVectors(base.target, base.position).normalize();
    rest.yaw = Math.atan2(dir.x, -dir.z);
    rest.pitch = Math.asin(dir.y);
    rest.reach = Math.max(0.5, (base.position.z - PIVOT_Z) / -dir.z);
    rest.pivot.copy(base.position).addScaledVector(dir, rest.reach);
    look.pitch = clampPitch(look.pitch);

    if (mode === 'room') orbit(view, current);
    camera.aspect = aspect;
    apply();
  }

  /** Pose for a look: on the orbit, pulled in wherever a wall would be in the way. */
  function orbit(at: Look, out: Pose): Pose {
    const yaw = rest.yaw + at.yaw;
    const pitch = rest.pitch + clampPitch(at.pitch);
    dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    back.copy(dir).negate();
    const radius = Math.min(rest.reach * at.zoom, reachInBox(rest.pivot, back));
    out.position.copy(rest.pivot).addScaledVector(back, radius);
    out.target.copy(out.position).addScaledVector(dir, Math.max(radius, 1));
    out.fov = base.fov;
    return out;
  }

  function apply(): void {
    camera.position.copy(current.position);
    if (camera.fov !== current.fov) {
      camera.fov = current.fov;
    }
    camera.updateProjectionMatrix();
    camera.lookAt(current.target);
  }

  function onPointerMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || looking.dragging) return;
    pointer.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      (event.clientY / window.innerHeight) * 2 - 1,
    );
  }
  window.addEventListener('pointermove', onPointerMove);

  const looking = listenForLook(element, {
    enabled: () => mode === 'room',
    turn(yaw, pitch) {
      look.yaw += yaw;
      look.pitch = clampPitch(look.pitch + pitch);
    },
    zoom(factor) {
      look.zoom = MathUtils.clamp(look.zoom * factor, ZOOM_MIN, 1);
    },
    onFirstLook: options.onFirstLook,
  });

  /**
   * Whether the view or the lean is still catching up. Once both are within a
   * hair (far under a pixel), they snap to where they were going, so the
   * resting frame is exactly the settled pose.
   */
  function moving(): boolean {
    const turning =
      Math.abs(look.yaw - view.yaw) + Math.abs(look.pitch - view.pitch) > 1e-4 ||
      Math.abs(look.zoom - view.zoom) > 1e-4;
    const target = reduceMotion.matches ? 0 : 1;
    const leaning =
      Math.abs(pointer.x * target - lean.x) + Math.abs(pointer.y * target - lean.y) > 1e-3;
    if (!turning) Object.assign(view, look);
    if (!leaning) lean.set(pointer.x * target, pointer.y * target);
    return turning || leaning;
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  return {
    get mode() {
      return mode;
    },
    resize: frame,
    /** Moves the camera on by `dt`; true while it is still easing towards where it is headed. */
    update(dt: number): boolean {
      if (mode !== 'room') {
        apply();
        return false;
      }
      const still = reduceMotion.matches;
      const follow = still ? 1 : 1 - Math.exp(-dt * 9);
      view.yaw += (look.yaw - view.yaw) * follow;
      view.pitch += (look.pitch - view.pitch) * follow;
      view.zoom += (look.zoom - view.zoom) * follow;
      orbit(view, current);

      const k = 1 - Math.exp(-dt * 2.5);
      lean.x += ((still ? 0 : pointer.x) - lean.x) * k;
      lean.y += ((still ? 0 : pointer.y) - lean.y) * k;
      // No idle sway: a camera that never rests makes fine detail crawl and shimmer.
      const side = lean.x * 0.14;
      const yaw = rest.yaw + view.yaw;
      // Sideways relative to where the camera faces, so the lean reads the same on every wall.
      current.position.x += Math.cos(yaw) * side;
      current.position.z += Math.sin(yaw) * side;
      current.position.y += -lean.y * 0.07;
      apply();
      return moving();
    },

    /** Pose that makes `surface` fill the viewport edge to edge. */
    fillPose(surface: Surface, margin = 0.94): Pose {
      const tan = Math.tan(MathUtils.degToRad(BASE_FOV / 2));
      const distance =
        Math.min(surface.height / (2 * tan), surface.width / (2 * tan * aspect)) * margin;
      return {
        position: surface.center.clone().addScaledVector(surface.normal, distance),
        target: surface.center.clone(),
        fov: BASE_FOV,
      };
    },

    /** Pose that shows all of `surface` with some room around it. */
    fitPose(surface: Surface, padding = 1.25): Pose {
      const tan = Math.tan(MathUtils.degToRad(BASE_FOV / 2));
      const distance =
        Math.max(surface.height / (2 * tan), surface.width / (2 * tan * aspect)) * padding;
      return {
        position: surface.center.clone().addScaledVector(surface.normal, distance),
        target: surface.center.clone(),
        fov: BASE_FOV,
      };
    },

    /** Where the visitor was looking, for flying back. */
    homePose(): Pose {
      return orbit(look, { position: new Vector3(), target: new Vector3(), fov: base.fov });
    },

    /**
     * Scripted move. The path bows upwards a little so it reads as a person
     * leaning in rather than a dolly on rails. Resolves when the camera arrives.
     */
    async flyTo(
      tweens: Tweens,
      to: Pose,
      { duration = 2.4, easing = ease.inOutQuint, arc = 0.12, returnToRoom = false } = {},
    ): Promise<void> {
      mode = 'flying';
      const from: Pose = {
        position: current.position.clone(),
        target: current.target.clone(),
        fov: current.fov,
      };
      // Turn the head by yaw and pitch rather than sliding the target point,
      // which could pass through the camera when it turns round.
      const a = heading(from);
      const b = heading(to);
      const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      await tweens.run({
        duration: reduceMotion.matches ? Math.min(duration, 0.6) : duration,
        easing,
        update: (t) => {
          current.position.lerpVectors(from.position, to.position, t);
          current.position.y += Math.sin(Math.PI * t) * arc;
          const yaw = a.yaw + turn * t;
          const pitch = MathUtils.lerp(a.pitch, b.pitch, t);
          current.target
            .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
            .multiplyScalar(MathUtils.lerp(a.distance, b.distance, t))
            .add(current.position);
          current.fov = MathUtils.lerp(from.fov, to.fov, t);
        },
      });
      mode = returnToRoom ? 'room' : 'held';
      if (returnToRoom) {
        lean.set(0, 0);
        Object.assign(view, look);
      }
    },

    dispose(): void {
      window.removeEventListener('pointermove', onPointerMove);
      looking.dispose();
    },
  };
}

export type CameraRig = ReturnType<typeof createCameraRig>;
