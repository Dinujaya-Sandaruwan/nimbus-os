import {
  Color,
  type ColorRepresentation,
  type HemisphereLight,
  type Light,
  type MeshStandardMaterial,
} from 'three';

/**
 * Sets one part of the scene for a time of day: 0 is night, 1 is full day,
 * anything between is a blend. Lights are dimmed to zero rather than hidden,
 * so the shaders never recompile mid-transition.
 */
export type Daylight = (t: number) => void;

export interface LightLook {
  color: ColorRepresentation;
  intensity: number;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Blends a light's colour and strength between its night and day looks. */
export function lightBlend(light: Light, night: LightLook, day: LightLook): Daylight {
  const from = new Color(night.color);
  const to = new Color(day.color);
  return (t) => {
    light.color.copy(from).lerp(to, t);
    light.intensity = lerp(night.intensity, day.intensity, t);
  };
}

/** Blends a hemisphere light's sky, ground and strength. */
export function hemisphereBlend(
  light: HemisphereLight,
  night: { sky: ColorRepresentation; ground: ColorRepresentation; intensity: number },
  day: { sky: ColorRepresentation; ground: ColorRepresentation; intensity: number },
): Daylight {
  const sky = [new Color(night.sky), new Color(day.sky)] as const;
  const ground = [new Color(night.ground), new Color(day.ground)] as const;
  return (t) => {
    light.color.copy(sky[0]).lerp(sky[1], t);
    light.groundColor.copy(ground[0]).lerp(ground[1], t);
    light.intensity = lerp(night.intensity, day.intensity, t);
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

/** A lamp that is on at night and off by day: its lights and glowing parts. */
export function nightLamp(lights: Light[], materials: MeshStandardMaterial[] = []): Daylight {
  const lightLevels = lights.map((light) => light.intensity);
  const glowLevels = materials.map((material) => material.emissiveIntensity);
  return (t) => {
    // Lamps go out over the first half of the dawn, like someone switching them off.
    const on = 1 - Math.min(1, t * 1.6);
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
