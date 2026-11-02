import { ShaderChunk } from 'three';

const DIRECT =
  'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const SHADOWED = '( directLight.visible && receiveShadow )';

/**
 * Whether a punctual light adds anything to this fragment. Out of a spot's
 * cone or past a light's cut-off distance its colour is zero; facing away,
 * every term of the lit materials' BRDFs is scaled by a clamped N·L of zero.
 * Clear coat (its own normal) and toon shading (a ramp that is not zero
 * facing away) light the back too, so they only skip dark lights.
 */
const REACHES = /* glsl */ `
#if defined( USE_CLEARCOAT ) || defined( TOON )
	#define LIGHT_REACHES( light ) ( light.visible )
#else
	#define LIGHT_REACHES( light ) ( light.visible && dot( geometryNormal, light.direction ) > 0.0 )
#endif
`;

let patched = false;

/**
 * Lets fragments skip the lights that cannot reach them. three evaluates the
 * full BRDF (and the shadow lookup's arithmetic) for every point, spot and
 * directional light on every fragment, even where the light is zero: outside
 * a spot's cone, past a light's range, or behind the surface. Each skipped
 * light would have added exactly zero, so the picture is unchanged, while
 * the GPU can skip the work for every group of pixels it misses.
 * Must run before the first program compiles; later calls do nothing.
 */
export function skipUnreachedLights(): void {
  if (patched) return;
  patched = true;
  const chunk = ShaderChunk.lights_fragment_begin;
  if (!chunk.includes(DIRECT) || !chunk.includes(SHADOWED)) return;
  ShaderChunk.lights_fragment_begin = chunk
    .replace('IncidentLight directLight;', `IncidentLight directLight;\n${REACHES}`)
    .replaceAll(SHADOWED, '( LIGHT_REACHES( directLight ) && receiveShadow )')
    .replaceAll(DIRECT, `if ( LIGHT_REACHES( directLight ) ) ${DIRECT}`);
}
