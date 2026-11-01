import {
  Color,
  type ColorRepresentation,
  type HemisphereLight,
  type Light,
  type MeshStandardMaterial,
} from 'three';

/**
 * Sets one part of the scene for a time of day: 0 is night, 1 is full day,
 * EVENING (0.5) is dusk, anything between is a blend. Lights are dimmed to
 * zero rather than hidden, so the shaders never recompile mid-transition.
 */
export type Daylight = (t: number) => void;

export interface LightLook {
  color: ColorRepresentation;
  intensity: number;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** The three looks the room has. */
export type TimeOfDay = 'night' | 'evening' | 'day';

/** Where evening sits on the way from night (0) to day (1). */
export const EVENING = 0.5;

/** The two looks a time of day falls between, and how far it is from the first. */
function between<T>(t: number, night: T, evening: T, day: T): [T, T, number] {
  return t <= EVENING
    ? [night, evening, t / EVENING]
    : [evening, day, (t - EVENING) / (1 - EVENING)];
}

/** A value with its own night, evening and day levels. */
export function lerp3(t: number, night: number, evening: number, day: number): number {
  const [from, to, k] = between(t, night, evening, day);
  return lerp(from, to, k);
}

/** Three colours for night, evening and day; evening defaults to halfway. */
function colorKeys(
  night: ColorRepresentation,
  day: ColorRepresentation,
  evening?: ColorRepresentation,
) {
  const from = new Color(night);
  const to = new Color(day);
  const dusk = evening === undefined ? from.clone().lerp(to, 0.5) : new Color(evening);
  return (t: number, out: Color) => {
    const [a, b, k] = between(t, from, dusk, to);
    out.copy(a).lerp(b, k);
  };
}

function levelKeys(night: number, day: number, evening?: number) {
  const dusk = evening ?? lerp(night, day, 0.5);
  return (t: number) => lerp3(t, night, dusk, day);
}

/**
 * Blends a light's colour and strength between its night and day looks,
 * through an evening look if it has one.
 */
export function lightBlend(
  light: Light,
  night: LightLook,
  day: LightLook,
  evening?: LightLook,
): Daylight {
  const color = colorKeys(night.color, day.color, evening?.color);
  const level = levelKeys(night.intensity, day.intensity, evening?.intensity);
  return (t) => {
    color(t, light.color);
    light.intensity = level(t);
  };
}

interface HemisphereLook {
  sky: ColorRepresentation;
  ground: ColorRepresentation;
  intensity: number;
}

/** Blends a hemisphere light's sky, ground and strength. */
export function hemisphereBlend(
  light: HemisphereLight,
  night: HemisphereLook,
  day: HemisphereLook,
  evening?: HemisphereLook,
): Daylight {
  const sky = colorKeys(night.sky, day.sky, evening?.sky);
  const ground = colorKeys(night.ground, day.ground, evening?.ground);
  const level = levelKeys(night.intensity, day.intensity, evening?.intensity);
  return (t) => {
    sky(t, light.color);
    ground(t, light.groundColor);
    light.intensity = level(t);
  };
}

/** Fades a material's self-light, e.g. a lamp shade that is lit at night. */
export function emissiveBlend(
  material: MeshStandardMaterial,
  night: number,
  day: number,
): Daylight {
  return (t) => {
    material.emissiveIntensity = lerp(night, day, t);
  };
}

/** How bright lamps still read against the last of the daylight at dusk. */
const EVENING_LAMP = 0.8;

/**
 * How far a lamp is switched on: fully at night, a little lower in the
 * evening (where the dusk light outshines it), off by day. Lamps go out early
 * on the way from evening to day, like someone switching them off.
 */
export function lampOn(t: number): number {
  if (t <= EVENING) return 1 - (1 - EVENING_LAMP) * (t / EVENING);
  return EVENING_LAMP * (1 - Math.min(1, (t - EVENING) / 0.2));
}

/** A lamp that is on at night and in the evening, and off by day: its lights and glowing parts. */
export function nightLamp(lights: Light[], materials: MeshStandardMaterial[] = []): Daylight {
  const lightLevels = lights.map((light) => light.intensity);
  const glowLevels = materials.map((material) => material.emissiveIntensity);
  return (t) => {
    const on = lampOn(t);
    lights.forEach((light, i) => (light.intensity = (lightLevels[i] ?? 0) * on));
    materials.forEach((m, i) => (m.emissiveIntensity = (glowLevels[i] ?? 0) * on));
  };
}

/** Runs several daylight setters as one. */
export function allOf(...parts: Daylight[]): Daylight {
  return (t) => {
    for (const part of parts) part(t);
  };
}
