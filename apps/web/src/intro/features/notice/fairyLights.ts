import {
  CatmullRomCurve3,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  Vector3,
} from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { type Daylight, lampOn, nightLamp } from '@/intro/shared/render/daylight';
import { tube } from '@/intro/shared/render/meshes';

const WARM = new Color('#ffb566');
const BULBS = 26;
/** Steady glow of each bulb. Real fairy lights hold still; pulsing read as flicker. */
const LEVEL = 2.6;

/**
 * Warm fairy lights draped over the cork board in three swags. The bulbs are
 * one instanced mesh; two point lights stand in for all of them. They are
 * on at night and in the evening; by day they are switched off.
 */
export function buildFairyLights(): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'fairy-lights';
  const z = ROOM.backZ + 0.05;
  const left = CORKBOARD.x - CORKBOARD.width / 2 - 0.08;
  const right = CORKBOARD.x + CORKBOARD.width / 2 + 0.08;
  const top = CORKBOARD.y + CORKBOARD.height / 2 + 0.06;

  // Hooks at the ends and two in between; the wire sags between them.
  const anchors = [0, 1 / 3, 2 / 3, 1].map((t) => left + (right - left) * t);
  const points: Vector3[] = [];
  for (const [i, a] of anchors.slice(0, -1).entries()) {
    const b = anchors[i + 1] ?? a;
    const sag = 0.1 + (i % 2) * 0.03;
    for (let s = 0; s < 8; s++) {
      const t = s / 8;
      points.push(
        new Vector3(
          a + (b - a) * t,
          top - Math.sin(Math.PI * t) * sag,
          z + Math.sin(Math.PI * t) * 0.02,
        ),
      );
    }
  }
  points.push(new Vector3(right, top, z));
  const curve = new CatmullRomCurve3(points);
  group.add(
    tube(points, 0.0015, new MeshStandardMaterial({ color: '#1e2a1e', roughness: 0.6 }), {
      segments: 160,
      radialSegments: 4,
      castShadow: false,
    }),
  );

  const glass = new MeshBasicMaterial({ color: '#ffffff' });
  const bulbs = new InstancedMesh(new SphereGeometry(1, 10, 8), glass, BULBS);
  const matrix = new Matrix4();
  const at = new Vector3();
  for (let i = 0; i < BULBS; i++) {
    curve.getPointAt((i + 0.5) / BULBS, at);
    at.y -= 0.012;
    matrix.makeScale(0.0065, 0.0095, 0.0065).setPosition(at);
    bulbs.setMatrixAt(i, matrix);
    bulbs.setColorAt(i, WARM.clone().multiplyScalar(LEVEL));
  }
  group.add(bulbs);

  const lights = [-0.28, 0.28].map((offset) => {
    // Held off the wall so the board gets an even wash instead of a hotspot.
    const light = new PointLight(WARM, 0.8, 2.6, 2);
    light.position.set(CORKBOARD.x + offset * CORKBOARD.width, top - 0.28, z + 0.55);
    return light;
  });
  group.add(...lights);

  const lamp = nightLamp(lights);
  return {
    group,
    daylight: (t) => {
      lamp(t);
      // Switched off, the bulbs are pale amber glass.
      glass.color.setScalar(0.28 + 0.72 * lampOn(t));
    },
  };
}
