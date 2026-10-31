import { Color, Group, MeshBasicMaterial, PointLight, Vector3 } from 'three';

import { NEON, ROOM } from '@/intro/shared/layout';
import { glass } from '@/intro/shared/render/materials';
import { box, markDynamic, place, tube } from '@/intro/shared/render/meshes';

const CYAN = new Color('#35e8ff');
const MAGENTA = new Color('#ff3fcf');

function neonMaterial(color: Color, intensity: number): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: color.clone().multiplyScalar(intensity) });
}

/**
 * A "</>" neon sign above the monitor. The slash buzzes and drops out now and
 * then, like old neon does.
 */
export function buildNeonSign() {
  const group = new Group();
  group.name = 'neon-sign';
  const z = ROOM.backZ + 0.045;
  const at = (x: number, y: number) => new Vector3(NEON.x + x, NEON.y + y, z);

  const bracketMaterial = neonMaterial(CYAN, 5);
  const slashMaterial = neonMaterial(MAGENTA, 5.5);
  const radius = 0.0075;
  const options = { castShadow: false, receiveShadow: false, segments: 40, radialSegments: 10 };

  // Sharp corners on neon still have a small bend radius.
  const left = [
    at(-0.17, 0.1),
    at(-0.245, 0.02),
    at(-0.255, 0),
    at(-0.245, -0.02),
    at(-0.17, -0.1),
  ];
  const right = left.map((point) => at(-(point.x - NEON.x), point.y - NEON.y));
  const slash = [at(-0.05, -0.12), at(0, 0), at(0.05, 0.12)];
  group.add(tube(left, radius, bracketMaterial, options));
  group.add(tube(right, radius, bracketMaterial, options));
  const slashTube = tube(slash, radius, slashMaterial, options);
  group.add(slashTube);

  // Clear acrylic backing on standoffs. Dull reflections, or it mirrors the
  // tubes in the baked environment and reads as a light box.
  const acrylic = glass('#dfe8ff', 0.05);
  acrylic.envMapIntensity = 0.25;
  group.add(
    place(
      box(0.62, 0.32, 0.006, acrylic, {
        castShadow: false,
        receiveShadow: false,
        radius: 0.002,
      }),
      NEON.x,
      NEON.y,
      ROOM.backZ + 0.03,
    ),
  );

  // Out in the room rather than against the wall, so the wall gets a wash, not a hotspot.
  const cyanLight = new PointLight(CYAN, 1.1, 3, 2);
  cyanLight.position.set(NEON.x - 0.15, NEON.y - 0.1, z + 0.45);
  const magentaLight = markDynamic(new PointLight(MAGENTA, 1, 3, 2));
  magentaLight.position.set(NEON.x + 0.05, NEON.y - 0.1, z + 0.45);
  group.add(cyanLight, magentaLight);

  const slashBase = slashMaterial.color.clone();
  const magentaBase = magentaLight.intensity;
  let nextGlitch = 4;
  let glitchUntil = 0;

  return {
    group,
    update(elapsed: number): void {
      if (elapsed > nextGlitch) {
        glitchUntil = elapsed + 0.18 + Math.random() * 0.25;
        nextGlitch = elapsed + 5 + Math.random() * 9;
      }
      let level = 0.97 + Math.sin(elapsed * 120) * 0.03;
      if (elapsed < glitchUntil) level = Math.random() > 0.5 ? 0.15 : 0.8;
      slashMaterial.color.copy(slashBase).multiplyScalar(level);
      magentaLight.intensity = magentaBase * level;
    },
  };
}
