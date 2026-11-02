import { CustomBlending, MeshPhysicalMaterial, OneFactor, OneMinusSrcAlphaFactor } from 'three';

import { lerp3 } from '@/intro/shared/render/daylight';

/** How much the smoked glass darkens what is behind it, seen straight on. */
const TINT = 0.2;

/**
 * Smoked tempered glass for the side panel. It is drawn as reflection only:
 * no diffuse at all (clean glass scatters nothing), the lamps' highlights at
 * full strength, and the room's reflection weighted toward grazing angles.
 * The environment map is a soft stand-in for the room, so reflected straight
 * on it laid a flat grey haze over the parts; real glass reflects about 4%
 * there and most of its picture toward the edge of view, which is what makes
 * it read as glass. A faint cool sheen at grazing angles keeps the pane there
 * at night, when the environment is too dark to show it.
 *
 * The blend adds the reflection at full strength and dims what is behind by
 * the alpha, the way glass passes most light and reflects a little.
 */
export function createTemperedGlass() {
  const sheen = { value: 0 };
  /** How much more of the room the glass reflects toward grazing angles. By day that reflection is bright enough to hide the parts. */
  const glance = { value: 3 };
  const material = new MeshPhysicalMaterial({
    color: '#000000',
    roughness: 0.05,
    metalness: 0,
    ior: 1.52,
    specularIntensity: 0.9,
    transparent: true,
    depthWrite: false,
    envMapIntensity: 1,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glassSheen = sheen;
    shader.uniforms.glassGlance = glance;
    shader.fragmentShader = `uniform float glassSheen;\nuniform float glassGlance;\n${shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float glassFacing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
      float glassGrazing = pow(1.0 - glassFacing, 4.0);
      outgoingLight = reflectedLight.directSpecular
        + reflectedLight.indirectSpecular * (0.2 + glassGlance * glassGrazing)
        + vec3(0.55, 0.62, 0.7) * glassSheen * glassGrazing;
      diffuseColor.a = clamp(${TINT.toFixed(2)} + glassGrazing * 0.5, 0.0, 1.0);
      #include <opaque_fragment>`,
    )}`;
  };
  material.customProgramCacheKey = () => 'tempered-glass';

  return {
    material,
    /** 0 (night) to 1 (day): the dark room needs the sheen; by day the room's reflection is enough. */
    daylight(t: number): void {
      material.envMapIntensity = lerp3(t, 2.4, 1.6, 0.35);
      glance.value = lerp3(t, 3, 2.4, 1);
      sheen.value = lerp3(t, 0.09, 0.05, 0);
    },
  };
}

export type TemperedGlass = ReturnType<typeof createTemperedGlass>;
