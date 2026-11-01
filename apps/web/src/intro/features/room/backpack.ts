import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  MathUtils,
  MeshStandardMaterial,
  type Texture,
  TorusGeometry,
  Vector3,
} from 'three';

import { DESK, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';

import { smoothstep, softBox } from './chairParts';

const BODY = { width: 0.3, height: 0.44, depth: 0.17 };
const FABRIC = '#2f3a33';
const SIZE = 512;
/** How far the pack leans back against the wall. */
const LEAN = -0.1;

/** The main compartment, centred on the origin: a domed top, a slumped full front and a few creases. */
function bodyDeform(p: Vector3): void {
  const halfW = BODY.width / 2;
  const halfD = BODY.depth / 2;
  const t = MathUtils.clamp((p.y + BODY.height / 2) / BODY.height, 0, 1);
  p.x *= 1 - 0.16 * smoothstep(0.7, 1, t);
  p.z *= 1 - 0.3 * smoothstep(0.65, 1, t);
  if (p.z > 0) {
    const across = Math.min(1, Math.abs(p.x) / halfW);
    p.z += 0.018 * Math.sin(Math.PI * t) * (1 - across * across);
    p.z += 0.0022 * Math.sin(p.y * 70 + p.x * 25) * smoothstep(0.2, 0.5, t);
  }
  // The unpacked top sags forward and down.
  p.y -= 0.015 * smoothstep(0.6, 1, t) * ((p.z / halfD + 1) / 2);
  p.x += Math.sign(p.x) * 0.0025 * Math.sin(p.y * 48) * smoothstep(0.15, 0.4, t);
}

/** Front z of the body at a local height, so pockets sit on the bulge rather than in it. */
function frontAt(y: number): number {
  const p = new Vector3(0, y, BODY.depth / 2);
  bodyDeform(p);
  return p.z;
}

interface Maps {
  map: Texture;
  normalMap: Texture;
}

/** A ripstop weave: a fine basket pattern with a heavier thread every few millimetres. */
function ripstop(x: number, y: number): number {
  const weave = 0.5 + 0.22 * Math.sin((x * Math.PI) / 2) * Math.sin((y * Math.PI) / 2);
  return weave + (x % 24 < 1.5 || y % 24 < 1.5 ? 0.18 : 0);
}

/** Colour and relief for one face of the bag, drawn by `draw` over plain ripstop. */
function bagPanel(
  draw?: (color: CanvasRenderingContext2D, height: CanvasRenderingContext2D) => void,
): Maps {
  const color = createCanvas(SIZE);
  const height = createCanvas(SIZE);
  color.ctx.fillStyle = FABRIC;
  color.ctx.fillRect(0, 0, SIZE, SIZE);
  height.ctx.fillStyle = '#808080';
  height.ctx.fillRect(0, 0, SIZE, SIZE);
  draw?.(color.ctx, height.ctx);
  const pixels = height.ctx.getImageData(0, 0, SIZE, SIZE).data;
  const field = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      field[i] = (pixels[i * 4] ?? 0) / 255 + ripstop(x, y) * 0.12;
    }
  }
  return { map: canvasTexture(color.canvas), normalMap: normalTexture(field, SIZE, 1.8) };
}

/** A coil zip: a recessed tape with a raised row of teeth along `path`. */
function zip(
  color: CanvasRenderingContext2D,
  height: CanvasRenderingContext2D,
  path: (ctx: CanvasRenderingContext2D) => void,
) {
  const stroke = (ctx: CanvasRenderingContext2D, style: string, width: number, dash: number[]) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    path(ctx);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  stroke(color, '#1b1e1c', 16, []);
  stroke(height, '#5c5c5c', 16, []);
  stroke(color, '#0d0e0e', 6, [2, 2]);
  stroke(height, '#c0c0c0', 6, [2, 2]);
}

/** A row of stitches, sunk into the fabric. */
function stitch(
  color: CanvasRenderingContext2D,
  height: CanvasRenderingContext2D,
  path: (ctx: CanvasRenderingContext2D) => void,
) {
  for (const [ctx, style] of [
    [color, '#46504a'],
    [height, '#555'],
  ] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    path(ctx);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** The main compartment's front: the zip running round its top, edge stitching, a lash tab. */
function frontPanel(): Maps {
  return bagPanel((color, height) => {
    stitch(color, height, (ctx) => ctx.strokeRect(10, 10, SIZE - 20, SIZE - 20));
    zip(color, height, (ctx) => {
      ctx.moveTo(26, 300);
      ctx.quadraticCurveTo(26, 34, 120, 34);
      ctx.lineTo(392, 34);
      ctx.quadraticCurveTo(486, 34, 486, 300);
    });
    for (const ctx of [color, height]) {
      ctx.fillStyle = ctx === color ? '#1a1c1b' : '#a0a0a0';
      ctx.fillRect(SIZE / 2 - 22, SIZE - 70, 44, 52);
    }
  });
}

/** The front pocket: zip across the top, a rubber patch, bound edges. */
function pocketPanel(): Maps {
  return bagPanel((color, height) => {
    stitch(color, height, (ctx) => ctx.strokeRect(14, 14, SIZE - 28, SIZE - 28));
    zip(color, height, (ctx) => {
      ctx.moveTo(40, 92);
      ctx.lineTo(SIZE - 40, 92);
    });
    for (const ctx of [color, height]) {
      ctx.fillStyle = ctx === color ? '#232625' : '#b8b8b8';
      ctx.beginPath();
      ctx.roundRect(SIZE / 2 - 70, 250, 140, 66, 14);
      ctx.fill();
    }
    color.fillStyle = '#5d6660';
    color.font = 'bold 34px sans-serif';
    color.textAlign = 'center';
    color.textBaseline = 'middle';
    color.fillText('TRAIL', SIZE / 2, 284);
  });
}

/**
 * A strap swept along a curve: a flat padded band `width` wide, its broad
 * face turned towards `facing` (which can change along the strap).
 */
function strap(
  points: Vector3[],
  width: number,
  thickness: number,
  facing: (p: Vector3) => Vector3,
): BufferGeometry {
  const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.4);
  const steps = 64;
  const positions: number[] = [];
  const indices: number[] = [];
  const side = new Vector3();
  const normal = new Vector3();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u);
    side.crossVectors(tangent, facing(p)).normalize();
    normal.crossVectors(side, tangent).normalize();
    for (const [s, n] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      positions.push(
        p.x + side.x * s * (width / 2) + normal.x * n * (thickness / 2),
        p.y + side.y * s * (width / 2) + normal.y * n * (thickness / 2),
        p.z + side.z * s * (width / 2) + normal.z * n * (thickness / 2),
      );
    }
    if (i < steps) {
      for (let k = 0; k < 4; k++) {
        const a = i * 4 + k;
        const b = i * 4 + ((k + 1) % 4);
        indices.push(a, b, a + 4, b, b + 4, a + 4);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A zip pull: a rubberised tab on a small ring. */
function pull(rubber: MeshStandardMaterial, metal: MeshStandardMaterial): Group {
  const group = new Group();
  group.add(place(makeMesh(new TorusGeometry(0.0035, 0.0008, 6, 12), metal), 0, 0, 0));
  group.add(place(box(0.008, 0.028, 0.003, rubber, { radius: 0.0012 }), 0, -0.017, 0));
  return group;
}

/**
 * A backpack dropped against the wall between the desk and the bed, leaning
 * back, one shoulder strap flopped out on the floor.
 */
export function buildBackpack(): Group {
  const plainMaps = bagPanel();
  const plain = new MeshStandardMaterial({ ...plainMaps, roughness: 0.82 });
  const base = new MeshStandardMaterial({ color: '#1e2320', roughness: 0.85 });
  const front = new MeshStandardMaterial({ ...frontPanel(), roughness: 0.82 });
  const pocketFront = new MeshStandardMaterial({ ...pocketPanel(), roughness: 0.82 });
  const webbing = new MeshStandardMaterial({ color: '#1b1c1e', roughness: 0.9 });
  // Shoulder straps are padded in the bag's own fabric, a shade darker from handling.
  const padding = new MeshStandardMaterial({ color: '#29322d', roughness: 0.86 });
  const rubber = new MeshStandardMaterial({ color: '#141515', roughness: 0.55 });
  const gunmetal = new MeshStandardMaterial({ color: '#4a4c50', roughness: 0.4, metalness: 0.7 });
  const mesh = new MeshStandardMaterial({ color: '#232826', roughness: 0.95 });

  const pack = new Group();
  const body = makeMesh(
    softBox(BODY.width, BODY.height, BODY.depth, 0.05, [16, 24, 10], bodyDeform),
    [plain, plain, plain, base, front, plain],
  );
  pack.add(place(body, 0, BODY.height / 2, 0));

  // Front pocket, sitting on the body's bulge.
  const pocketY = -0.09;
  const pocket = makeMesh(
    softBox(0.24, 0.21, 0.045, 0.02, [12, 12, 4], (p) => {
      if (p.z > 0)
        p.z += 0.012 * Math.max(0, 1 - (p.x / 0.12) ** 2) * Math.max(0, 1 - (p.y / 0.105) ** 2);
    }),
    [plain, plain, plain, base, pocketFront, plain],
  );
  pack.add(place(pocket, 0, BODY.height / 2 + pocketY, frontAt(pocketY) + 0.016));
  const pocketPull = pull(rubber, gunmetal);
  pack.add(
    place(
      pocketPull,
      0.085,
      BODY.height / 2 + pocketY + 0.07,
      frontAt(pocketY) + 0.042,
      [0.15, 0, 0.1],
    ),
  );
  // The main zip's two pulls, parked together on the top.
  for (const [x, spin] of [
    [0.035, 0.2],
    [0.06, -0.15],
  ] as const) {
    pack.add(place(pull(rubber, gunmetal), x, BODY.height - 0.012, 0.045, [-1.2, spin, 0]));
  }
  // Grab handle.
  pack.add(
    tube(
      [
        new Vector3(-0.035, BODY.height - 0.025, -0.045),
        new Vector3(-0.02, BODY.height + 0.008, -0.05),
        new Vector3(0.02, BODY.height + 0.008, -0.05),
        new Vector3(0.035, BODY.height - 0.025, -0.045),
      ],
      0.005,
      webbing,
      { segments: 16, radialSegments: 6 },
    ),
  );
  // Mesh bottle pocket on the right side.
  pack.add(
    place(
      makeMesh(softBox(0.03, 0.15, 0.12, 0.012, [3, 8, 8]), mesh),
      BODY.width / 2 + 0.008,
      0.085,
      0.005,
    ),
  );
  // The strap still lying against the back panel.
  pack.add(
    makeMesh(
      strap(
        [
          new Vector3(0.06, BODY.height - 0.04, -0.08),
          new Vector3(0.08, 0.26, -0.115),
          new Vector3(0.1, 0.1, -0.11),
          new Vector3(0.12, 0.03, -0.088),
        ],
        0.055,
        0.014,
        () => new Vector3(0, 0, -1),
      ),
      padding,
    ),
  );
  pack.rotation.x = LEAN;

  const group = new Group();
  group.name = 'backpack';
  group.add(pack);
  // The other strap, slid off the top and over the side onto the floor.
  // Built in the untilted frame so its floor run lies on the floor.
  const lift = (x: number, y: number, z: number) =>
    new Vector3(
      x,
      y * Math.cos(LEAN) - z * Math.sin(LEAN),
      y * Math.sin(LEAN) + z * Math.cos(LEAN),
    );
  group.add(
    makeMesh(
      strap(
        [
          lift(-0.06, BODY.height - 0.04, -0.085),
          lift(-0.12, BODY.height - 0.03, -0.06),
          new Vector3(-0.158, 0.3, -0.07),
          new Vector3(-0.168, 0.17, -0.05),
          new Vector3(-0.18, 0.05, -0.03),
          new Vector3(-0.235, 0.008, 0.02),
          new Vector3(-0.31, 0.008, -0.03),
          new Vector3(-0.28, 0.008, -0.12),
          new Vector3(-0.15, 0.012, -0.12),
          lift(-0.1, 0.03, -0.088),
        ],
        0.055,
        0.012,
        (p) =>
          new Vector3(0, 1, 0)
            .lerp(new Vector3(-1, 0.2, 0), smoothstep(0.015, 0.06, p.y))
            .normalize(),
      ),
      padding,
    ),
  );

  // Back to the right-hand wall, between the end of the desk and the bed.
  group.position.set(ROOM.maxX - 0.15, 0, DESK.frontZ + 0.75);
  group.rotation.y = -Math.PI / 2 + 0.3;
  return group;
}
