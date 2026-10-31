import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  MeshStandardMaterial,
  RepeatWrapping,
  Vector2,
} from 'three';

import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

import { slab } from './deskGear';

/** A5 hardcover notebook, in metres. */
const BOOK = { width: 0.15, length: 0.212, cover: 0.0016, block: 0.0128 };

/** Pebbled leatherette, for the cover's bump map. */
function grainTexture() {
  const size = 256;
  const { canvas, ctx } = createCanvas(size, size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const rng = createRng(19);
  for (let i = 0; i < 5000; i++) {
    const shade = Math.floor(90 + rng() * 80);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 0.8 + rng() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = canvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 4);
  return texture;
}

/** The fore-edge of a page block: hundreds of sheets, slightly uneven, cream. */
function pageEdgeTexture() {
  const { canvas, ctx } = createCanvas(64, 256);
  ctx.fillStyle = '#e9e1cc';
  ctx.fillRect(0, 0, 64, 256);
  const rng = createRng(23);
  for (let y = 0; y < 256; y += 1.5) {
    ctx.fillStyle = `rgba(120, 104, 80, ${0.08 + rng() * 0.16})`;
    ctx.fillRect(0, y, 64, 0.6);
  }
  // Thumbed grime towards the middle of the edge, where the pages get opened.
  const grime = ctx.createLinearGradient(0, 0, 64, 0);
  grime.addColorStop(0, 'rgba(110, 92, 64, 0)');
  grime.addColorStop(0.5, 'rgba(110, 92, 64, 0.12)');
  grime.addColorStop(1, 'rgba(110, 92, 64, 0)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, 64, 256);
  return canvasTexture(canvas);
}

/**
 * A closed A5 notebook: leatherette boards over a cream page block, a
 * rounded spine, the elastic closure band and a ribbon marker trailing out.
 * The spine is at -x; the bottom edge, where the ribbon comes out, is at +z.
 */
export function notebook(): Group {
  const group = new Group();
  const { width, length, cover, block } = BOOK;
  const leather = new MeshStandardMaterial({
    color: '#1f232b',
    roughness: 0.62,
    bumpMap: grainTexture(),
    bumpScale: 0.6,
    envMapIntensity: 0.7,
  });
  group.add(makeMesh(slab(width, length, cover, 0.005, 0.0004), leather));
  const lid = makeMesh(slab(width, length, cover, 0.005, 0.0004), leather);
  lid.position.y = cover + block;
  group.add(lid);

  // Page block, set in from the boards on the three open sides.
  const edges = new MeshStandardMaterial({ map: pageEdgeTexture(), roughness: 0.92 });
  const pageWidth = width - 0.0055;
  const pages = makeMesh(new BoxGeometry(pageWidth, block, length - 0.006), edges);
  pages.position.set(-width / 2 + pageWidth / 2 + 0.0015, cover + block / 2, 0);
  group.add(pages);

  // Rounded spine: half an oval tube wrapped round the block.
  const spine = makeMesh(
    new CylinderGeometry(1, 1, length - 0.001, 24, 1, true, Math.PI, Math.PI).rotateX(Math.PI / 2),
    leather,
  );
  spine.scale.set(0.0032, (block + cover * 2) / 2, 1);
  spine.position.set(-width / 2 + 0.0024, (block + cover * 2) / 2, 0);
  group.add(spine);

  // Elastic closure band, running along the length near the fore-edge and
  // wrapping round both ends.
  const elastic = new MeshStandardMaterial({ color: '#15171c', roughness: 0.75 });
  const bandX = width / 2 - 0.016;
  const height = block + cover * 2;
  group.add(place(box(0.0068, 0.0007, length + 0.001, elastic), bandX, height + 0.00035, 0));
  group.add(place(box(0.0068, 0.0007, length + 0.001, elastic), bandX, -0.00005, 0));
  for (const end of [-1, 1]) {
    group.add(
      place(
        box(0.0068, height + 0.0012, 0.0008, elastic),
        bandX,
        height / 2,
        end * (length / 2 + 0.0004),
      ),
    );
  }

  // Ribbon marker: out from between the pages, over the bottom edge and onto the desk.
  const ribbon = new MeshStandardMaterial({ color: '#7d2329', roughness: 0.55 });
  const ribbonX = -0.012;
  const drop = place(
    box(0.0055, 0.0004, height * 0.62, ribbon, { castShadow: false }),
    ribbonX,
    height * 0.34,
    length / 2 - 0.0012,
    [Math.PI / 2 - 0.25, 0, 0],
  );
  group.add(drop);
  const tail = place(
    box(0.0055, 0.0004, 0.05, ribbon, { castShadow: false }),
    ribbonX + 0.006,
    0.0003,
    length / 2 + 0.026,
    [0, -0.22, 0],
  );
  group.add(tail);
  return group;
}

/** Half a lathe profile in metres, turned about y, from the tip upwards. */
function turned(points: [number, number][], segments = 24) {
  return new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    segments,
  );
}

/**
 * A click ballpoint pen lying along +x (tip at -x): chrome cone and tip,
 * a soft rubber grip, a gloss barrel, the clip and the plunger.
 */
export function pen(color = '#1e3f73'): Group {
  const group = new Group();
  const chrome = metal('#c9ccd1', 0.18);
  const grip = new MeshStandardMaterial({ color: '#202125', roughness: 0.85 });
  const barrel = new MeshStandardMaterial({ color, roughness: 0.22, envMapIntensity: 1.1 });
  const r = 0.0048;

  const parts = new Group();
  parts.add(
    makeMesh(
      turned([
        [0, 0],
        [0.0004, 0],
        [0.0006, 0.0015],
        [0.0018, 0.004],
        [0.0034, 0.011],
        [0.0036, 0.012],
      ]),
      chrome,
    ),
  );
  parts.add(
    makeMesh(
      turned([
        [0.0036, 0.012],
        [0.0043, 0.014],
        [0.0042, 0.026],
        [0.0045, 0.038],
        [0.0045, 0.042],
      ]),
      grip,
    ),
  );
  parts.add(
    makeMesh(
      turned([
        [0.0045, 0.042],
        [r, 0.043],
        [r, 0.118],
        [0.0046, 0.124],
        [0.0038, 0.127],
        [0, 0.127],
      ]),
      barrel,
    ),
  );
  // Chrome band where the barrel meets the grip.
  parts.add(
    place(makeMesh(new CylinderGeometry(r + 0.0002, r + 0.0002, 0.0018, 24), chrome), 0, 0.0435, 0),
  );
  // Plunger.
  parts.add(place(makeMesh(new CylinderGeometry(0.0026, 0.003, 0.009, 20), chrome), 0, 0.131, 0));
  // Clip: a flat chrome strip down the barrel from the top, ending in a bead.
  const clip = new Group();
  clip.add(place(box(0.0032, 0.042, 0.0012, chrome, { radius: 0.0005 }), 0, 0.099, r + 0.0012));
  clip.add(place(box(0.0032, 0.004, 0.0024, chrome, { radius: 0.0006 }), 0, 0.119, r + 0.0004));
  clip.add(
    place(
      makeMesh(new CylinderGeometry(0.0013, 0.0013, 0.0034, 12).rotateZ(Math.PI / 2), chrome),
      0,
      0.079,
      r + 0.0018,
    ),
  );
  parts.add(clip);

  // Lie it down along +x, resting on the barrel, with the clip turned up and to one side.
  parts.rotation.set(0, 0, -Math.PI / 2);
  const roll = new Group();
  roll.add(parts);
  roll.rotation.x = -0.7;
  roll.position.set(-0.064, r, 0);
  group.add(roll);
  return group;
}
