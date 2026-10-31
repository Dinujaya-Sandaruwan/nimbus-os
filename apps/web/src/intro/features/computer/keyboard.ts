import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  Group,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  Euler,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { box, makeMesh, place } from '@/intro/shared/render/meshes';

import { buildLegends, LEGENDS, type LegendCap } from './keyLegends';

/** One key unit, the width of a letter key. */
const U = 0.019;
const CAP_HEIGHT = 0.0095;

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
 * A keycap: wider at the foot than the top, with a shallow dish in the top
 * for the fingertip, so the board reads as keys and not a grid of cubes.
 */
function keycap(units: number): BufferGeometry {
  const width = units * U - 0.0022;
  const depth = U - 0.0022;
  const geometry = new BoxGeometry(width, CAP_HEIGHT, depth, Math.max(4, units * 4), 2, 4);
  const position = geometry.attributes.position;
  if (!position) return geometry;
  const inset = 0.0018;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const up = y / CAP_HEIGHT + 0.5;
    const nx = x / (width / 2);
    const nz = z / (depth / 2);
    // Taper the sides in towards the top, a little more at the back.
    const px = x - nx * inset * up;
    const pz = z - nz * inset * up * (nz < 0 ? 1.3 : 1);
    let py = y;
    if (up > 0.99) {
      // Cylindrical dish across the key, as on most profiles.
      py -= 0.0006 * (1 - Math.min(1, nx * nx)) ** 0.5 * (1 - nz * nz * 0.3);
    }
    position.setXYZ(i, px, py, pz);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Row tilt and height of a sculpted profile: the number row leans back
 * towards the typist, the bottom rows lean forward.
 */
const ROW_TILT = [0.16, 0.12, 0.05, 0, -0.06, -0.1];
const ROW_RISE = [0.0016, 0.0012, 0.0005, 0, 0.0002, 0.0004];

export function buildKeyboard() {
  const group = new Group();
  const width = WIDTH_UNITS * U + 0.016;
  const depth = 6.5 * U + 0.016;

  // Anodised aluminium case with a slightly raised back edge.
  const frame = new MeshStandardMaterial({ color: '#3a3c42', roughness: 0.42, metalness: 0.65 });
  group.add(place(box(width, 0.016, depth, frame, { radius: 0.004, segments: 3 }), 0, 0.008, 0));
  group.add(
    place(box(width, 0.004, 0.012, frame, { radius: 0.002 }), 0, 0.017, -depth / 2 + 0.006),
  );

  // Switch plate: the backlight shows through the gaps between keycaps.
  const backlight = new MeshStandardMaterial({
    color: '#16171b',
    roughness: 0.6,
    emissive: new Color('#7a6bff'),
    emissiveIntensity: 0,
  });
  group.add(
    place(box(width - 0.012, 0.002, depth - 0.012, backlight, { castShadow: false }), 0, 0.0165, 0),
  );

  const caps: Record<Tone, BufferGeometry[]> = { alpha: [], modifier: [], accent: [] };
  const legends: LegendCap[] = [];
  const rowIndex = ROWS.map(() => 0);
  // Just above the dished top, where the legend is printed.
  const onTop = new Matrix4().makeTranslation(0, CAP_HEIGHT / 2 - 0.0004, 0);
  const shapes = new Map<number, BufferGeometry>();
  const originX = (-WIDTH_UNITS * U) / 2;
  const originZ = (-6.5 * U) / 2 + U / 2;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const one = new Vector3(1, 1, 1);
  for (const key of layout()) {
    let shape = shapes.get(key.units);
    if (!shape) {
      shape = keycap(key.units);
      shapes.set(key.units, shape);
    }
    const z = originZ + (key.row === 0 ? 0 : key.row + 0.5) * U;
    turn.setFromEuler(new Euler(ROW_TILT[key.row] ?? 0, 0, 0));
    matrix.compose(new Vector3(originX + key.x, 0.0225 + (ROW_RISE[key.row] ?? 0), z), turn, one);
    caps[key.tone].push(shape.clone().applyMatrix4(matrix));
    const index = rowIndex[key.row] ?? 0;
    rowIndex[key.row] = index + 1;
    legends.push({
      text: LEGENDS[key.row]?.[index] ?? '',
      ink: key.tone,
      width: key.units * U - 0.0022 - 0.0036,
      depth: U - 0.0022 - 0.0041,
      matrix: matrix.clone().multiply(onTop),
    });
  }
  const tones: Record<Tone, string> = {
    alpha: '#d2cdc3',
    modifier: '#7f838b',
    accent: '#b9573d',
  };
  for (const tone of ['alpha', 'modifier', 'accent'] as const) {
    const merged = mergeGeometries(caps[tone]);
    group.add(
      makeMesh(
        merged,
        // PBT plastic: a dry, slightly textured matte.
        new MeshStandardMaterial({ color: tones[tone], roughness: 0.72, envMapIntensity: 0.6 }),
      ),
    );
  }
  const printed = buildLegends(legends);
  group.add(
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
  return { group, backlight };
}
