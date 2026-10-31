import { Color, MeshPhysicalMaterial, MeshStandardMaterial, type ColorRepresentation } from 'three';

/** Matte or satin plastic. */
export function plastic(color: ColorRepresentation, roughness = 0.55): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness: 0 });
}

/** Painted or brushed metal. */
export function metal(color: ColorRepresentation, roughness = 0.35): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness: 1 });
}

/** Clear or tinted glass without the cost of a transmission pass. */
export function glass(tint: ColorRepresentation = '#9fb4c8', opacity = 0.14): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: tint,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    opacity,
    depthWrite: false,
    envMapIntensity: 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  });
}

/**
 * Something that glows: a flat colour pushed past 1.0 so the bloom pass picks
 * it up. `intensity` scales the HDR value.
 */
export function glow(color: ColorRepresentation, intensity: number): MeshStandardMaterial {
  const base = new Color(color);
  return new MeshStandardMaterial({
    color: '#000000',
    emissive: base,
    emissiveIntensity: intensity,
    roughness: 0.4,
    metalness: 0,
  });
}
