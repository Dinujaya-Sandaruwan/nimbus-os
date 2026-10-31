import { Color, type Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight } from 'three';

const pale = new Color();
const grey = new Color();

/**
 * index.ts paints the RGB in bright, saturated colour. The PC shows it the
 * way a good build does: through frosted diffusers, pale and dim, never neon.
 * Each LED keeps the material index.ts writes to (`source`) apart from the one
 * that is drawn, and copies a quiet version across just before drawing.
 */
export class Led {
  readonly source = new MeshBasicMaterial({ color: new Color('#050507') });
  /** Frosted diffuser: a light grey plastic with a faint glow. */
  readonly material: MeshStandardMaterial;

  constructor(
    private readonly strength: number,
    color = '#9a9ea6',
  ) {
    this.material = new MeshStandardMaterial({
      color,
      roughness: 0.6,
      metalness: 0,
      emissive: '#000000',
    });
  }

  sync(): void {
    const c = this.source.color;
    const level = Math.max(c.r, c.g, c.b);
    // Mostly white with a hint of the hue, kept well under the bloom threshold.
    pale.copy(c).lerp(grey.setScalar(level), 0.78);
    this.material.emissive.copy(pale).multiplyScalar(this.strength);
  }
}

/** The power button's light pipe: the same idea, a softer copy of the ring colour. */
export class RingLight {
  readonly source = new MeshBasicMaterial({ color: new Color('#000000') });

  constructor(
    readonly material: MeshBasicMaterial,
    private readonly strength: number,
  ) {}

  sync(): void {
    this.material.color.copy(this.source.color).multiplyScalar(this.strength);
  }
}

/**
 * One soft, warm-white light inside the case in place of coloured lamps, like
 * the LED strip a builder tucks behind the top edge. index.ts drives `source`
 * (its colour cycles, which is ignored: the strip is plain white); the real
 * light follows at a fraction. In standby the strip keeps a low glow, so the
 * parts behind the glass still read at night instead of a black box.
 */
export class CaseLight {
  readonly source = new PointLight('#ffffff', 0);
  readonly light: PointLight;

  constructor(
    private readonly strength: number,
    private readonly standby: number,
  ) {
    this.light = new PointLight('#ffe6cc', standby, 0.75, 1.2);
  }

  sync(): void {
    this.light.intensity = this.standby + this.source.intensity * this.strength;
  }
}

/** Runs every `sync` just before `mesh` is drawn, so the quiet copies are never a frame behind. */
export function syncBefore(mesh: Mesh, items: { sync(): void }[]): void {
  mesh.onBeforeRender = () => {
    for (const item of items) item.sync();
  };
}
