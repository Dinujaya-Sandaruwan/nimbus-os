import { DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';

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
    interior: new MeshStandardMaterial({ color: '#141518', roughness: 0.7, metalness: 0.2 }),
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
    /** Nickel-plated copper heatpipes and screws. */
    nickel: metal('#c9cbcf', 0.22),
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
    /** Tempered glass, tinted a little grey: mostly reflection, a dim view inside. */
    glass: new MeshPhysicalMaterial({
      color: '#0c0e12',
      roughness: 0.03,
      metalness: 0,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      envMapIntensity: 1.1,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      reflectivity: 0.6,
      side: DoubleSide,
    }),
  };
}

export type TowerMaterials = ReturnType<typeof createTowerMaterials>;
