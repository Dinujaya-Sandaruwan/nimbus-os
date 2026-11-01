import {
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  LatheGeometry,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';

import { type Batch } from './batch';
import { knurledHead } from './shapes';
import { pumpCapTexture, radiatorSideTexture } from './textures';
import { type Led } from './towerLeds';
import { type TowerMaterials } from './towerMaterials';
import { BOARD_X, RADIATOR, ROOF_FAN, SOCKET } from './towerSpec';

/** Face of the pump's cap, toward the glass. */
const CAP_X = 0.0415;
/** The pump's back, on the cold plate. */
const BASE_X = BOARD_X - 0.008;
const PUMP_R = 0.034;
/** Hose radius, braided sleeve over rubber. */
const HOSE = 0.0055;
/** Height of the two hose fittings on the pump, and where they meet the radiator. */
const HOSES = [
  { y: SOCKET.y + 0.012, tankX: 0.02, tankZ: 0.068 },
  { y: SOCKET.y - 0.012, tankX: -0.006, tankZ: 0.08 },
] as const;

/** A lathe profile of (radius, distance toward the board), turned to run along x from `x`. */
function lathe(points: [number, number][], x: number, segments = 48) {
  const geometry = new LatheGeometry(
    points.map(([r, h]) => new Vector2(r, h)),
    segments,
  );
  // Lathe axis y -> x.
  geometry.rotateZ(-Math.PI / 2);
  geometry.translate(x, 0, 0);
  return geometry;
}

/**
 * The AIO pump on the CPU: a satin body on a nickel cold plate, an X-shaped
 * bracket with knurled nuts, a frosted ring under a machined bezel, and a
 * smoked-glass top with the mark.
 */
function pump(batch: Batch, m: TowerMaterials, led: Led): void {
  const { y, z } = SOCKET;
  // Cold plate and its retention ring.
  batch.cylinder(
    m.nickel,
    0.028,
    BOARD_X - BASE_X - 0.003,
    'x',
    (BASE_X + BOARD_X - 0.003) / 2,
    y,
    z,
    {
      segments: 40,
    },
  );
  // X bracket with a nut at each standoff.
  for (const angle of [Math.PI / 4, -Math.PI / 4]) {
    batch.box(m.gunmetal, 0.003, 0.009, 0.112, BASE_X - 0.0015, y, z, {
      radius: 0.001,
      rotation: [angle, 0, 0],
    });
  }
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const py = y + sy * 0.039;
      const pz = z + sz * 0.039;
      batch.add(m.aluminium, knurledHead(0.0048, 0.006, 22), BASE_X - 0.006, py, pz, [
        0,
        0,
        Math.PI / 2,
      ]);
      batch.cylinder(m.nickel, 0.0045, 0.001, 'x', BASE_X - 0.0094, py, pz, {
        radiusTop: 0.0048,
        segments: 18,
      });
    }
  }
  // Body: slightly tapered, chamfered at both ends.
  const length = BASE_X - CAP_X - 0.0035;
  batch.add(
    m.cover,
    lathe(
      [
        [0, 0],
        [PUMP_R - 0.0028, 0],
        [PUMP_R - 0.0014, 0.0006],
        [PUMP_R - 0.0004, 0.002],
        [PUMP_R, 0.004],
        [PUMP_R + 0.0008, length - 0.003],
        [PUMP_R + 0.0004, length],
        [0, length],
      ],
      CAP_X + 0.0035,
      64,
    ),
    0,
    y,
    z,
    undefined,
    { castShadow: true },
  );
  // Fine ribs round the body, in a darker strip.
  batch.cylinder(m.abs, PUMP_R + 0.0006, 0.008, 'x', CAP_X + 0.016, y, z, { segments: 64 });
  // Frosted light ring under the bezel.
  const ring = new CylinderGeometry(PUMP_R - 0.002, PUMP_R - 0.002, 0.0026, 64, 1, true);
  ring.rotateZ(-Math.PI / 2);
  batch.add(led.material, ring, CAP_X + 0.0026, y, z);
  // Machined bezel with a bright chamfer, round the glass.
  batch.add(
    m.aluminium,
    lathe(
      [
        [0.0245, 0.0002],
        [0.0255, 0],
        [PUMP_R - 0.0042, 0],
        [PUMP_R - 0.0028, 0.0011],
        [PUMP_R - 0.0028, 0.0014],
        [0.0245, 0.0014],
        [0.0245, 0.0002],
      ],
      CAP_X,
      64,
    ),
    0,
    y,
    z,
  );
  const glass = new MeshStandardMaterial({
    map: pumpCapTexture(),
    roughness: 0.12,
    metalness: 0.4,
    envMapIntensity: 1.2,
  });
  batch.add(glass, new CircleGeometry(0.0247, 48), CAP_X + 0.0004, y, z, [0, -Math.PI / 2, 0]);

  // Hose fittings: a stub out of the body's front, an elbow, and a nozzle turned toward the glass.
  for (const hose of HOSES) {
    const surface = z + Math.sqrt(PUMP_R ** 2 - (hose.y - y) ** 2);
    batch.cylinder(m.abs, 0.0052, 0.012, 'z', 0.06, hose.y, surface + 0.003, { segments: 20 });
    batch.add(m.abs, new SphereGeometry(0.0058, 20, 12), 0.06, hose.y, surface + 0.009);
    batch.cylinder(m.abs, 0.0052, 0.012, 'x', 0.054, hose.y, surface + 0.009, { segments: 20 });
    batch.cylinder(m.nickel, 0.0063, 0.004, 'x', 0.0485, hose.y, surface + 0.009, {
      segments: 24,
    });
  }
}

/**
 * The braided hoses from the pump's elbows up to the radiator's end tank.
 * They run as two parallel arcs a hose-width apart: the upper one ends at the
 * rear fitting, the lower one at the front, so they never cross or touch, and
 * each rises straight into its fitting.
 */
function hoses(batch: Batch, m: TowerMaterials): void {
  const [upper, lower] = HOSES;
  const routes = [
    [
      [0.046, upper.y, -0.051],
      [0.036, upper.y + 0.001, -0.05],
      [0.026, upper.y + 0.009, -0.036],
      [0.02, 0.402, -0.012],
      [0.018, 0.417, 0.016],
      [0.018, 0.429, 0.044],
      [upper.tankX, 0.438, upper.tankZ - 0.002],
      [upper.tankX, 0.4475, upper.tankZ],
    ],
    [
      [0.046, lower.y, -0.051],
      [0.035, lower.y + 0.001, -0.05],
      [0.02, lower.y + 0.01, -0.034],
      [0.008, 0.38, -0.008],
      [0.0, 0.399, 0.022],
      [-0.004, 0.415, 0.05],
      [lower.tankX, 0.429, lower.tankZ - 0.006],
      [lower.tankX, 0.438, lower.tankZ - 0.001],
      [lower.tankX, 0.4475, lower.tankZ],
    ],
  ];
  for (const points of routes) {
    const curve = new CatmullRomCurve3(
      points.map(([x, y, z]) => new Vector3(x, y, z)),
      false,
      'centripetal',
    );
    const length = curve.getLength();
    batch.add(m.sleeve, new TubeGeometry(curve, 64, HOSE, 14, false), 0, 0, 0, undefined, {
      uv: [length / 0.016, 2],
    });
  }
}

/**
 * 240 mm radiator under the roof: a core of tubes and fins between black
 * side channels, end tanks, and the hose fittings on the front tank.
 */
function radiator(batch: Batch, m: TowerMaterials): void {
  const { x, top, thickness, back, front } = RADIATOR;
  const y = top - thickness / 2;
  const coreBack = back + 0.008;
  const coreFront = front - 0.028;
  const width = 0.12;
  batch.box(
    m.fins,
    width,
    thickness - 0.004,
    coreFront - coreBack,
    x,
    y,
    (coreBack + coreFront) / 2,
    { uv: [width / 0.0075, 1] },
  );
  // Side channels, with the glass-side one carrying a printed label.
  for (const side of [-1, 1]) {
    batch.box(
      m.paint,
      0.0018,
      thickness,
      coreFront - coreBack + 0.004,
      x + side * (width / 2 + 0.0009),
      y,
      (coreBack + coreFront) / 2,
      {
        radius: 0.0005,
      },
    );
  }
  const label = new MeshStandardMaterial({
    map: radiatorSideTexture(),
    roughness: 0.55,
    metalness: 0.3,
  });
  batch.add(
    label,
    new PlaneGeometry(coreFront - coreBack, thickness - 0.004),
    x - width / 2 - 0.0019,
    y,
    (coreBack + coreFront) / 2,
    [0, -Math.PI / 2, 0],
  );
  // End tanks.
  batch.box(m.cover, width + 0.006, thickness, front - coreFront, x, y, (front + coreFront) / 2, {
    radius: 0.0035,
    castShadow: true,
  });
  batch.box(m.cover, width + 0.006, thickness, coreBack - back, x, y, (back + coreBack) / 2, {
    radius: 0.003,
  });
  // Hose fittings under the front tank.
  for (const hose of HOSES) {
    batch.cylinder(m.abs, 0.0058, 0.008, 'y', hose.tankX, top - thickness - 0.004, hose.tankZ, {
      segments: 20,
    });
    batch.cylinder(m.nickel, 0.0064, 0.004, 'y', hose.tankX, top - thickness - 0.009, hose.tankZ, {
      segments: 24,
    });
  }
  // Fan screws through the fans' corners into the channels.
  for (const fz of ROOF_FAN.z) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        batch.cylinder(
          m.abs,
          0.0028,
          0.0016,
          'y',
          x + sx * 0.0525,
          ROOF_FAN.y - 0.0133,
          fz + sz * 0.0525,
          {
            segments: 12,
          },
        );
      }
    }
  }
}

/** The CPU cooler: pump, hoses and radiator. */
export function buildCooler(batch: Batch, m: TowerMaterials, led: Led): void {
  pump(batch, m, led);
  hoses(batch, m);
  radiator(batch, m);
}
