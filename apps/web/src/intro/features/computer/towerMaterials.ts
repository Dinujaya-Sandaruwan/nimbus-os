import {
  CustomBlending,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from 'three';

import { metal, plastic } from '@/intro/shared/render/materials';

import { braidTexture, finTexture, grainTexture } from './caseTextures';

/** Every surface finish in the PC, made once and shared by all its parts. */
export function createTowerMaterials() {
  const grain = grainTexture();
  grain.repeat.set(6, 6);
  const fins = finTexture();
  return {
    /** Outer panels: black powder-coated steel with a satin sheen. */
    paint: new MeshStandardMaterial({
      color: '#1d1e22',
      roughness: 0.62,
      roughnessMap: grain,
      metalness: 0.25,
    }),
    /** Inside of the chassis, a touch flatter. */
    interior: new MeshStandardMaterial({ color: '#1a1b1f', roughness: 0.66, metalness: 0.2 }),
    /** Cut sheet edges and pressings that catch the light. */
    edge: new MeshStandardMaterial({ color: '#2e3036', roughness: 0.45, metalness: 0.5 }),
    /** Black ABS: bezel frame, connectors, fan frames. */
    abs: plastic('#111214', 0.5),
    /** Satin plastic a shade lighter, for covers that should read against the board. */
    cover: new MeshStandardMaterial({ color: '#202227', roughness: 0.42, metalness: 0.15 }),
    rubber: plastic('#0a0a0b', 0.92),
    /** Grey rubber of grommets and anti-vibration pads. */
    greyRubber: plastic('#26272b', 0.85),
    /** Bead-blasted aluminium: thumbscrews, accents, the pump cap. */
    aluminium: metal('#a4a8af', 0.36),
    /** Dark anodised aluminium of heatsinks. */
    anodised: new MeshStandardMaterial({ color: '#33363d', roughness: 0.4, metalness: 0.85 }),
    /** Gunmetal for the VRM and I/O covers. */
    gunmetal: new MeshStandardMaterial({ color: '#4a4e57', roughness: 0.32, metalness: 0.9 }),
    /** Nickel-plated copper heatpipes, fittings and screws, satin so they never flare. */
    nickel: new MeshStandardMaterial({ color: '#b2b5ba', roughness: 0.42, metalness: 0.85 }),
    /** Zinc-plated steel of brackets and slot armour. */
    zinc: metal('#8e939b', 0.3),
    gold: metal('#c9a35a', 0.3),
    /** Bare fibreglass edge of a circuit board. */
    pcbEdge: plastic('#1b2219', 0.6),
    /** Black frit printed on the inside of the glass. */
    frit: new MeshStandardMaterial({ color: '#060607', roughness: 0.28, metalness: 0 }),
    sleeve: new MeshStandardMaterial({
      map: braidTexture(),
      color: '#ffffff',
      roughness: 0.62,
      metalness: 0,
    }),
    /** The edges of a fin stack, seen side-on. */
    fins: new MeshStandardMaterial({ map: fins, roughness: 0.45, metalness: 0.6 }),
    /**
     * Tempered glass: a faint grey tint over the interior with the room's
     * reflection added on top. The blend adds the lit colour at full strength
     * and only dims what is behind by the opacity, the way real glass passes
     * most light and reflects a little, instead of fading its reflection out
     * with its opacity.
     */
    glass: new MeshPhysicalMaterial({
      color: '#040506',
      roughness: 0.06,
      metalness: 0,
      ior: 1.52,
      specularIntensity: 0.9,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      envMapIntensity: 1.25,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    }),
    /** The ground edge of the glass, dark green-black like real tempered glass seen edge-on. */
    glassEdge: new MeshStandardMaterial({ color: '#0b1210', roughness: 0.3, metalness: 0 }),
  };
}

export type TowerMaterials = ReturnType<typeof createTowerMaterials>;
