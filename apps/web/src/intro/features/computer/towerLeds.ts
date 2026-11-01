import { Color, type Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight } from 'three';
import { markLive } from '@/intro/shared/render/materials';

const pale = new Color();
const grey = new Color();
const WARM = new Color('#ffe6cc');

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
    /** How far the colour is washed toward white by the diffuser. */
    private readonly wash = 0.3,
  ) {
    this.material = markLive(
      new MeshStandardMaterial({
        color,
        roughness: 0.6,
        metalness: 0,
        emissive: '#000000',
      }),
    );
  }

  sync(): void {
    const c = this.source.color;
    const level = Math.max(c.r, c.g, c.b);
    // The diffuser softens the hue a little; the strength keeps it under bloom.
    pale.copy(c).lerp(grey.setScalar(level), this.wash);
    this.material.emissive.copy(pale).multiplyScalar(this.strength);
  }
}

/** The power button's light pipe: the same idea, a softer copy of the ring colour. */
export class RingLight {
  readonly source = new MeshBasicMaterial({ color: new Color('#000000') });

  constructor(
    readonly material: MeshBasicMaterial,
    private readonly strength: number,
  ) {
    markLive(material);
  }

  sync(): void {
    this.material.color.copy(this.source.color).multiplyScalar(this.strength);
  }
}

/**
 * One soft light inside the case, like the LED strip a builder tucks behind
 * the top edge. index.ts drives `source`; the real light follows at a
 * fraction, warm white with the RGB colour mixed in as it comes up, so the
 * board takes on the build's colour once the machine is on. In standby the strip keeps a low glow, so the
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
    const on = this.source.intensity;
    this.light.intensity = this.standby + on * this.strength;
    this.light.color.copy(WARM).lerp(this.source.color, Math.min(on * 0.6, 0.3));
  }
}

/**
 * A small coloured light low in the case, standing in for the glow the fans
 * and strips throw on the parts round them. It takes the RGB colour at full
 * saturation but is weak and short-reaching, so it tints the interior, the
 * glass and a hand's width of desk by the tower without reaching the wall.
 * Dark while the machine is off.
 */
export class RgbLight {
  readonly source = new PointLight('#ffffff', 0);
  readonly light: PointLight;

  constructor(
    private readonly strength: number,
    distance: number,
  ) {
    this.light = new PointLight('#ffffff', 0, distance, 1);
  }

  sync(): void {
    this.light.intensity = this.source.intensity * this.strength;
    this.light.color.copy(this.source.color);
  }
}

/** Runs every `sync` just before `mesh` is drawn, so the quiet copies are never a frame behind. */
export function syncBefore(mesh: Mesh, items: { sync(): void }[]): void {
  mesh.onBeforeRender = () => {
    for (const item of items) item.sync();
  };
}
