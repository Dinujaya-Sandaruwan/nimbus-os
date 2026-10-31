import { MathUtils, type PerspectiveCamera, Vector2, Vector3 } from 'three';

import { ease, type Tweens } from '@/intro/shared/anim/tweens';
import { HERO_POINTS, ROOM } from '@/intro/shared/layout';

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
/** The camera never backs out through the open side of the room. */
const MAX_DISTANCE = ROOM.frontZ - 0.25 - ROOM.backZ;
/** Share of the half-frame the heroes may fill; the rest leaves room for lean and drift. */
const FRAME_MARGIN = 0.86;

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

/**
 * Owns the camera. At rest it frames the wall for the current aspect ratio,
 * leans a little towards the pointer and breathes; `flyTo` hands it over to
 * a scripted move.
 */
export function createCameraRig(camera: PerspectiveCamera) {
  const base: Pose = { position: new Vector3(), target: new Vector3(), fov: BASE_FOV };
  const current: Pose = { position: new Vector3(), target: new Vector3(), fov: BASE_FOV };
  const pointer = new Vector2();
  const lean = new Vector2();
  let mode: 'room' | 'flying' | 'held' = 'room';
  let aspect = 1;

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
    if (mode === 'room') {
      current.position.copy(base.position);
      current.target.copy(base.target);
      current.fov = base.fov;
    }
    camera.aspect = aspect;
    apply();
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
    if (event.pointerType !== 'mouse') return;
    pointer.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      (event.clientY / window.innerHeight) * 2 - 1,
    );
  }
  window.addEventListener('pointermove', onPointerMove);

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  return {
    get mode() {
      return mode;
    },
    resize: frame,
    update(dt: number, elapsed: number): void {
      if (mode !== 'room') {
        apply();
        return;
      }
      const still = reduceMotion.matches;
      const k = 1 - Math.exp(-dt * 2.5);
      lean.x += ((still ? 0 : pointer.x) - lean.x) * k;
      lean.y += ((still ? 0 : pointer.y) - lean.y) * k;
      const drift = still ? 0 : 1;
      current.position.set(
        base.position.x + lean.x * 0.14 + Math.sin(elapsed * 0.23) * 0.02 * drift,
        base.position.y - lean.y * 0.07 + Math.sin(elapsed * 0.31) * 0.012 * drift,
        base.position.z,
      );
      current.target.copy(base.target);
      current.fov = base.fov;
      apply();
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

    /** The resting pose, for flying back. */
    homePose(): Pose {
      return { position: base.position.clone(), target: base.target.clone(), fov: base.fov };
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
      await tweens.run({
        duration: reduceMotion.matches ? Math.min(duration, 0.6) : duration,
        easing,
        update: (t) => {
          current.position.lerpVectors(from.position, to.position, t);
          current.position.y += Math.sin(Math.PI * t) * arc;
          current.target.lerpVectors(from.target, to.target, t);
          current.fov = MathUtils.lerp(from.fov, to.fov, t);
        },
      });
      mode = returnToRoom ? 'room' : 'held';
      if (returnToRoom) lean.set(0, 0);
    },

    dispose(): void {
      window.removeEventListener('pointermove', onPointerMove);
    },
  };
}

export type CameraRig = ReturnType<typeof createCameraRig>;
