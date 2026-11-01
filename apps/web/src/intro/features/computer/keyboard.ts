import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Group,
  Matrix4,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { box, makeMesh, place, rod } from '@/intro/shared/render/meshes';

import { footSize, keycap, legendSize, topAt, U } from './keyboardCaps';
import { addSkirtGlow, glowingCaps, type GlowKey, ledColor, plateGlowTexture } from './keyGlow';
import { buildLegends, LEGENDS, type LegendCap } from './keyLegends';
import { markLive } from '@/intro/shared/render/materials';

type Row = (number | [gap: number])[];

/** Tenkeyless layout in key units; `[n]` is an n-unit gap. */
const ROWS: Row[] = [
  [1, [1], 1, 1, 1, 1, [0.5], 1, 1, 1, 1, [0.5], 1, 1, 1, 1, [0.25], 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, [0.25], 1, 1, 1],
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, [0.25], 1, 1, 1],
  [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
  [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75, [1.25], 1],
  [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25, [0.25], 1, 1, 1],
];
const WIDTH_UNITS = 18.25;

/** Off-white letters, grey modifiers and two terracotta accents, like a PBT keycap set. */
type Tone = 'alpha' | 'modifier' | 'accent';

interface Key {
  x: number;
  row: number;
  units: number;
  tone: Tone;
}

function layout(): Key[] {
  const keys: Key[] = [];
  ROWS.forEach((row, r) => {
    let cursor = 0;
    let inMainBlock = true;
    const main = row.filter((item) => !Array.isArray(item));
    const firstGap = row.findIndex((item) => Array.isArray(item) && item[0] >= 0.25);
    const mainCount = r === 0 || firstGap < 0 ? main.length : firstGap;
    let index = 0;
    for (const item of row) {
      if (Array.isArray(item)) {
        cursor += item[0];
        if (r > 0) inMainBlock = false;
        continue;
      }
      let tone: Tone = 'alpha';
      if (r === 0) tone = index === 0 ? 'accent' : 'modifier';
      else if (!inMainBlock) tone = 'modifier';
      else if (r === 3 && index === mainCount - 1) tone = 'accent';
      else if (r === 5) tone = item > 6 ? 'alpha' : 'modifier';
      else if (index === 0 || index === mainCount - 1) tone = 'modifier';
      keys.push({ x: (cursor + item / 2) * U, row: r, units: item, tone });
      cursor += item;
      index++;
    }
  });
  return keys;
}

/**
 * Row tilt and height of a sculpted profile: the number row leans back
 * towards the typist, the bottom rows lean forward.
 */
const ROW_TILT = [0.16, 0.12, 0.05, 0, -0.06, -0.1];
const ROW_RISE = [0.0016, 0.0012, 0.0005, 0, 0.0002, 0.0004];

/** The board leans back on its flip-out feet by this much (radians). */
const TILT = 0.04;
/** Height of the rubber pads under the front edge. */
const FRONT_FOOT = 0.0015;
/** Where the caps' centres sit above the bottom of the case. */
const CAP_Y = 0.0225;
/** How much of the backlight level reaches the foot of each cap's skirt. */
const SKIRT_GLOW = 0.5;

/** Distance between the two stabiliser housings under a long key. */
function stabSpan(units: number) {
  return units >= 6 ? 0.1 : 0.0238;
}

/**
 * Rubber pads at the front and flip-out feet at the back, sized so the tilted
 * board rests on all four. Returns how far up the case must sit for its feet
 * to touch y = 0.
 */
function addFeet(body: Group, width: number, depth: number) {
  const rubber = new MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.9 });
  const plastic = new MeshStandardMaterial({ color: '#2a2b30', roughness: 0.6 });
  const footZ = depth / 2 - 0.012;
  const backDrop = FRONT_FOOT + 2 * footZ * Math.tan(TILT);
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.03);
    const pad = makeMesh(new CylinderGeometry(0.005, 0.005, FRONT_FOOT, 20), rubber);
    body.add(place(pad, x, -FRONT_FOOT / 2, footZ));
    // Flip-out foot: a hinged plastic leg with a rubber tip.
    body.add(
      place(box(0.022, backDrop, 0.004, plastic, { radius: 0.001 }), x, -backDrop / 2, -footZ),
    );
    body.add(
      place(box(0.02, 0.0012, 0.0045, rubber, { radius: 0.0005 }), x, -backDrop + 0.0006, -footZ),
    );
  }
  return FRONT_FOOT * Math.cos(TILT) + footZ * Math.sin(TILT);
}

/**
 * USB-C lead plugged into the back of the case: a moulded plug with a strip
 * of its steel shell showing and a tapered strain-relief boot. Returns where
 * the cable leaves the boot, in the body's frame.
 */
function addPlug(body: Group, x: number, y: number, backZ: number) {
  const shell = new MeshStandardMaterial({ color: '#9a9ca1', roughness: 0.4, metalness: 0.6 });
  const moulding = new MeshStandardMaterial({ color: '#2c2d32', roughness: 0.55 });
  // Dark port slot in the case, a little bigger than the plug's shell.
  body.add(
    place(
      box(0.0098, 0.0036, 0.0006, new MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.8 }), {
        radius: 0.0012,
      }),
      x,
      y,
      backZ - 0.0002,
    ),
  );
  body.add(place(box(0.0084, 0.0026, 0.0016, shell, { radius: 0.0011 }), x, y, backZ - 0.0008));
  const housingLength = 0.015;
  const housingZ = backZ - 0.0016 - housingLength / 2;
  body.add(
    place(
      box(0.0115, 0.0062, housingLength, moulding, { radius: 0.0024, segments: 4 }),
      x,
      y,
      housingZ,
    ),
  );
  const bootStart = housingZ - housingLength / 2;
  const bootLength = 0.009;
  body.add(
    rod(
      new Vector3(x, y, bootStart + 0.001),
      new Vector3(x, y, bootStart - bootLength),
      0.0028,
      moulding,
      { radialSegments: 16 },
    ),
  );
  body.add(
    place(
      makeMesh(new CylinderGeometry(0.0025, 0.0028, 0.002, 16).rotateX(Math.PI / 2), moulding),
      x,
      y,
      bootStart - bootLength - 0.001,
    ),
  );
  return new Vector3(x, y, bootStart - bootLength - 0.002);
}

export function buildKeyboard() {
  const group = new Group();
  const body = new Group();
  body.rotation.x = TILT;
  group.add(body);
  const width = WIDTH_UNITS * U + 0.016;
  const depth = 6.5 * U + 0.016;

  // Anodised aluminium case with a slightly raised back edge.
  const frame = new MeshStandardMaterial({ color: '#3a3c42', roughness: 0.42, metalness: 0.65 });
  body.add(place(box(width, 0.016, depth, frame, { radius: 0.004, segments: 3 }), 0, 0.008, 0));
  body.add(place(box(width, 0.004, 0.012, frame, { radius: 0.002 }), 0, 0.017, -depth / 2 + 0.006));
  body.position.y = addFeet(body, width, depth);
  const cableStart = addPlug(body, -0.06, 0.008, -depth / 2);
  body.updateMatrix();
  cableStart.applyMatrix4(body.matrix);

  // Switch plate: dark, with the per-key backlight on its top face.
  const plateWidth = width - 0.012;
  const plateDepth = depth - 0.012;
  const plateColor = '#16171b';
  body.add(
    place(
      box(
        plateWidth,
        0.002,
        plateDepth,
        new MeshStandardMaterial({ color: plateColor, roughness: 0.6 }),
        {
          castShadow: false,
        },
      ),
      0,
      0.0165,
      0,
    ),
  );
  const backlight = markLive(
    new MeshStandardMaterial({
      color: plateColor,
      roughness: 0.6,
      emissive: new Color('#ffffff'),
      emissiveIntensity: 0,
    }),
  );
  const glowKeys: GlowKey[] = [];

  const caps: Record<Tone, BufferGeometry[]> = { alpha: [], modifier: [], accent: [] };
  const wires: { x: number; z: number; span: number }[] = [];
  const legends: LegendCap[] = [];
  const rowIndex = ROWS.map(() => 0);
  const shapes = new Map<number, BufferGeometry>();
  const originX = (-WIDTH_UNITS * U) / 2;
  const originZ = (-6.5 * U) / 2 + U / 2;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const led = new Color();
  for (const key of layout()) {
    let shape = shapes.get(key.units);
    if (!shape) {
      shape = keycap(key.units);
      shapes.set(key.units, shape);
    }
    const z = originZ + (key.row === 0 ? 0 : key.row + 0.5) * U;
    turn.setFromEuler(new Euler(ROW_TILT[key.row] ?? 0, 0, 0));
    matrix.compose(new Vector3(originX + key.x, CAP_Y + (ROW_RISE[key.row] ?? 0), z), turn, one);
    const across = key.x / (WIDTH_UNITS * U);
    const cap = shape.clone();
    addSkirtGlow(cap, ledColor(across, led));
    caps[key.tone].push(cap.applyMatrix4(matrix));
    glowKeys.push({ x: originX + key.x, z, units: key.units, across });
    if (key.units >= 2) wires.push({ x: originX + key.x, z, span: stabSpan(key.units) });
    const index = rowIndex[key.row] ?? 0;
    rowIndex[key.row] = index + 1;
    const units = key.units;
    const area = legendSize(units);
    legends.push({
      text: LEGENDS[key.row]?.[index] ?? '',
      ink: key.tone,
      width: area.width,
      depth: area.depth,
      surface: (x) => topAt(units, x),
      matrix: matrix.clone(),
    });
  }
  const tones: Record<Tone, string> = {
    alpha: '#d2cdc3',
    modifier: '#7f838b',
    accent: '#b9573d',
  };
  // The plate's top face carries the light pools round each cap.
  backlight.emissiveMap = plateGlowTexture(glowKeys, plateWidth, plateDepth);
  const plateTop = makeMesh(
    new PlaneGeometry(plateWidth - 0.001, plateDepth - 0.001).rotateX(-Math.PI / 2),
    backlight,
    { castShadow: false },
  );
  body.add(place(plateTop, 0, 0.0175 + 0.00005, 0));

  // The caps' skirts follow the backlight's level.
  const skirt = { value: 0 };
  for (const tone of ['alpha', 'modifier', 'accent'] as const) {
    const merged = mergeGeometries(caps[tone]);
    // PBT plastic: a dry, grainy matte with a weak, wide sheen, so a lamp
    // close overhead lifts a whole cap a little instead of burning a spot.
    const material = new MeshPhysicalMaterial({
      color: tones[tone],
      roughness: 0.86,
      specularIntensity: 0.32,
      envMapIntensity: 0.5,
    });
    glowingCaps(material, skirt);
    const mesh = makeMesh(merged, material);
    mesh.onBeforeRender = () => (skirt.value = backlight.emissiveIntensity * SKIRT_GLOW);
    body.add(mesh);
  }
  for (const cap of caps.alpha.concat(caps.modifier, caps.accent)) cap.dispose();

  // Stabiliser wires of the long keys: the steel bar lies on the plate just
  // behind the cap and bends forward under it at each end.
  const steel = new MeshStandardMaterial({ color: '#8c8f95', roughness: 0.45, metalness: 0.5 });
  const y = 0.0175 + 0.00035;
  for (const wire of wires) {
    const back = wire.z - footSize(1).depth / 2 - 0.0008;
    const ends = [-1, 1].map((side) => new Vector3(wire.x + (side * wire.span) / 2, y, back));
    const [left, right] = ends;
    if (!left || !right) continue;
    const options = { radialSegments: 6, castShadow: false };
    body.add(rod(left, right, 0.00035, steel, options));
    for (const end of ends) {
      body.add(rod(end, end.clone().setZ(back + 0.0012), 0.00035, steel, options));
    }
  }

  const printed = buildLegends(legends);
  body.add(
    makeMesh(
      mergeGeometries(printed.quads),
      new MeshStandardMaterial({
        map: printed.texture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        roughness: 0.7,
      }),
      { castShadow: false },
    ),
  );
  for (const quad of printed.quads) quad.dispose();
  for (const shape of shapes.values()) shape.dispose();
  return { group, backlight, cableStart };
}
