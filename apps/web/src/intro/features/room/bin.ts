import {
  Box3,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  type Mesh,
  MeshStandardMaterial,
  TorusGeometry,
} from 'three';

import { ROOM } from '@/intro/shared/layout';
import { contactShadow, makeMesh, place } from '@/intro/shared/render/meshes';
import { createCanvas, canvasTexture } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

import { crumpledPaper, type PaperKind, paperMaterials } from './binPaper';

/** Wall of the bin: 30 cm tall, tapering from 26 cm across at the rim to 22 at the foot. */
const BIN = { height: 0.3, top: 0.13, foot: 0.11 } as const;

/**
 * Alpha for the perforated sheet: staggered round holes, with plain bands at
 * the rim and the foot where the sheet is folded, and a plain strip at the
 * back where its ends overlap and are spot-welded.
 */
function perforation() {
  const width = 1024;
  const height = 384;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#000';
  const pitch = 8;
  for (let row = 0; row * pitch < height; row++) {
    const y = row * pitch + pitch / 2;
    if (y < 26 || y > height - 38) continue;
    for (let col = 0; col * pitch < width; col++) {
      const x = col * pitch + (row % 2 ? pitch / 2 : 0);
      // u = 0.5 is the back of the cylinder, towards the wall.
      if (Math.abs(x - width / 2) < 9) continue;
      ctx.beginPath();
      ctx.arc(x, y, 2.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvasTexture(canvas, { color: false });
}

/**
 * Roughness for the powder coat: a faint orange-peel mottle, and the foot
 * band and rim rubbed a little glossier where feet and hands catch them.
 */
function powderCoat() {
  const width = 512;
  const height = 192;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(31);
  ctx.fillStyle = 'rgb(140,140,140)';
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 2500; i++) {
    const v = 120 + Math.round(rng() * 40);
    ctx.fillStyle = `rgba(${v},${v},${v},0.5)`;
    ctx.fillRect(rng() * width, rng() * height, 2 + rng() * 4, 2 + rng() * 4);
  }
  // Scuffs: short horizontal rubs on the foot band, mostly at the front.
  for (let i = 0; i < 14; i++) {
    const x = (rng() < 0.7 ? 0.8 + rng() * 0.4 : rng()) * width;
    ctx.fillStyle = `rgba(80,80,80,${0.3 + rng() * 0.4})`;
    ctx.fillRect(x % width, height - 4 - rng() * 14, 8 + rng() * 30, 1 + rng() * 2);
  }
  return canvasTexture(canvas, { color: false });
}

/**
 * The empty bin, standing on its foot at the origin: a sheet of perforated
 * steel rolled into a tapered tube, its top edge rolled over a wire, its
 * foot beaded, with a solid floor.
 */
function binShell(): Group {
  const group = new Group();
  // Satin black powder coat, like the tower's panels: a paint, so only
  // slightly metallic.
  const coat = { color: '#26272b', roughness: 0.55, metalness: 0.25 };
  const solid = new MeshStandardMaterial(coat);
  // The holes are blended rather than alpha-tested: as they shrink to under
  // a pixel the mipmaps average them into an even see-through grey instead
  // of a moire of holes popping in and out while the camera moves.
  const sheet = new MeshStandardMaterial({
    ...coat,
    roughnessMap: powderCoat(),
    roughness: 1,
    alphaMap: perforation(),
    transparent: true,
    side: DoubleSide,
  });
  group.add(
    place(
      makeMesh(new CylinderGeometry(BIN.top, BIN.foot, BIN.height, 64, 1, true), sheet),
      0,
      BIN.height / 2,
      0,
    ),
  );
  // Rolled rim: the sheet wrapped over a wire, standing proud of the wall
  // inside and out.
  group.add(
    place(
      makeMesh(new TorusGeometry(BIN.top + 0.0004, 0.0042, 10, 72).rotateX(Math.PI / 2), solid, {
        castShadow: false,
      }),
      0,
      BIN.height - 0.0012,
      0,
    ),
  );
  // Beaded foot and the floor of the bin, sitting a few millimetres up.
  group.add(
    place(
      makeMesh(new TorusGeometry(BIN.foot + 0.0006, 0.0028, 8, 64).rotateX(Math.PI / 2), solid, {
        castShadow: false,
      }),
      0,
      0.0028,
      0,
    ),
  );
  group.add(
    place(makeMesh(new CylinderGeometry(BIN.foot, BIN.foot, 0.003, 64), solid), 0, 0.0045, 0),
  );
  // Soft shadow where the foot meets the floor.
  group.add(
    place(
      contactShadow({
        width: BIN.foot * 2,
        depth: BIN.foot * 2,
        radius: BIN.foot,
        spread: 0.03,
        strength: 0.55,
      }),
      0,
      0.0005,
      0,
    ),
  );
  return group;
}

const box = new Box3();

/** Sets a ball's height so its lowest point sinks a hair into whatever it rests on. */
function restOn(ball: Mesh, surface: number): Mesh {
  ball.position.y = 0;
  ball.updateMatrixWorld(true);
  box.setFromObject(ball, true);
  ball.position.y = surface - box.min.y - 0.002;
  return ball;
}

/** Bin under the desk, overflowing, with a few paper balls that missed. */
export function buildBin(): Group {
  const group = new Group();
  const binX = 0.62;
  const binZ = ROOM.backZ + 0.3;
  group.add(place(binShell(), binX, 0, binZ));

  const paper = paperMaterials();
  const ball = (seed: number, kind: PaperKind, diameter: number) => {
    const rng = createRng(seed * 13 + 1);
    const mesh = makeMesh(crumpledPaper(seed), paper[kind]);
    mesh.scale.setScalar(diameter);
    mesh.setRotationFromEuler(new Euler(rng() * 6.3, rng() * 6.3, rng() * 6.3));
    return mesh;
  };

  // Overflowing at the top.
  const top: [number, number, number, PaperKind, number][] = [
    [-0.03, 0.29, 0.02, 'printed', 0.065],
    [0.05, 0.31, -0.03, 'plain', 0.07],
    [0.01, 0.34, 0.01, 'ruled', 0.06],
  ];
  top.forEach(([x, y, z, kind, diameter], index) => {
    group.add(place(ball(index + 1, kind, diameter), binX + x, y, binZ + z));
  });

  // Shots that missed: different sheets screwed up to different sizes, each
  // lying on the boards with a soft shadow under it.
  const missed: [number, number, PaperKind, number][] = [
    [0.22, 0.18, 'printed', 0.068],
    [-0.07, 0.42, 'plain', 0.056],
    [0.4, 0.45, 'ruled', 0.074],
  ];
  missed.forEach(([x, z, kind, diameter], index) => {
    const mesh = restOn(ball(index + 11, kind, diameter), 0);
    group.add(place(mesh, binX + x, mesh.position.y, binZ + z));
    const footprint = diameter * 0.7;
    group.add(
      place(
        contactShadow({
          width: footprint,
          depth: footprint,
          radius: footprint / 2,
          spread: 0.018,
          strength: 0.5,
        }),
        binX + x,
        0.0005,
        binZ + z,
      ),
    );
  });
  return group;
}
