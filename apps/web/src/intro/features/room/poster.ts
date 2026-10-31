import { Group, MeshStandardMaterial, PlaneGeometry, type Texture } from 'three';

import { POSTER, ROOM } from '@/intro/shared/layout';
import { glass, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

const FRAME = 0.022;
const MAT = 0.03;

/** A retro print: a striped sun setting behind a wireframe grid, with a prompt under it. */
function printTexture(): Texture {
  const width = 512;
  const height = Math.round((width * (POSTER.height - 2 * MAT)) / (POSTER.width - 2 * MAT));
  const { canvas, ctx } = createCanvas(width, height);
  const horizon = height * 0.58;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#0b0620');
  sky.addColorStop(0.6, '#3a0f4f');
  sky.addColorStop(1, '#a3265f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon);

  const rng = createRng(31);
  ctx.fillStyle = 'rgba(255, 240, 255, 0.8)';
  for (let i = 0; i < 70; i++) {
    const r = rng() * 1.4 + 0.4;
    ctx.beginPath();
    ctx.arc(rng() * width, rng() * horizon * 0.6, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sun, cut by bands that get thicker towards the horizon.
  const sunR = width * 0.27;
  const sunY = horizon - sunR * 0.25;
  const sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sun.addColorStop(0, '#ffe66b');
  sun.addColorStop(0.55, '#ff7a45');
  sun.addColorStop(1, '#ff2d7a');
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, horizon);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(width / 2, sunY, sunR, 0, Math.PI * 2);
  ctx.fillStyle = sun;
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) {
    const t = i / 7;
    const y = sunY + sunR * (0.05 + t * 0.95);
    ctx.fillRect(0, y, width, 2 + t * 9);
  }
  ctx.restore();
  // The cut-outs let the sky show through.
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon);
  ctx.globalCompositeOperation = 'source-over';

  // Mountains in silhouette.
  ctx.fillStyle = '#12061f';
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  let x = 0;
  while (x < width) {
    x += 20 + rng() * 40;
    ctx.lineTo(Math.min(x, width), horizon - 10 - rng() * 60 * (1 - Math.abs(x / width - 0.5)));
  }
  ctx.lineTo(width, horizon);
  ctx.fill();

  ctx.fillStyle = '#07030f';
  ctx.fillRect(0, horizon, width, height - horizon);
  ctx.strokeStyle = '#ff3fcf';
  ctx.lineWidth = 1.6;
  ctx.shadowColor = '#ff3fcf';
  ctx.shadowBlur = 6;
  const floor = height * 0.86 - horizon;
  for (let i = 1; i < 12; i++) {
    const y = horizon + floor * (i / 12) ** 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  for (let i = -12; i <= 12; i++) {
    ctx.beginPath();
    ctx.moveTo(width / 2 + i * 8, horizon);
    ctx.lineTo(width / 2 + i * 70, horizon + floor);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#07030f';
  ctx.fillRect(0, horizon + floor, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#35e8ff';
  ctx.font = '500 26px "JetBrains Mono Variable", monospace';
  ctx.fillText('$ ./ship --friday', width / 2, horizon + floor + 40);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.font = '600 14px "Inter Variable", sans-serif';
  ctx.fillText('WORKS ON MY MACHINE  ·  EST. 2019', width / 2, height - 18);
  return canvasTexture(canvas);
}

/** Framed print behind glass, hung between the notice board and the monitor. */
export function buildPoster(): Group {
  const group = new Group();
  group.name = 'poster';
  const z = ROOM.backZ + 0.012;
  const frame = plastic('#0e0e11', 0.45);
  const { width, height } = POSTER;
  group.add(
    place(box(width, FRAME, 0.024, frame, { radius: 0.003 }), 0, height / 2 - FRAME / 2, 0),
  );
  group.add(
    place(box(width, FRAME, 0.024, frame, { radius: 0.003 }), 0, -height / 2 + FRAME / 2, 0),
  );
  group.add(
    place(box(FRAME, height, 0.024, frame, { radius: 0.003 }), -width / 2 + FRAME / 2, 0, 0),
  );
  group.add(
    place(box(FRAME, height, 0.024, frame, { radius: 0.003 }), width / 2 - FRAME / 2, 0, 0),
  );

  const mat = makeMesh(
    new PlaneGeometry(width - FRAME, height - FRAME),
    new MeshStandardMaterial({ color: '#d8d4ca', roughness: 0.9 }),
    { castShadow: false },
  );
  mat.position.z = -0.006;
  group.add(mat);
  const print = makeMesh(
    new PlaneGeometry(width - 2 * MAT, height - 2 * MAT),
    new MeshStandardMaterial({ map: printTexture(), roughness: 0.7 }),
    { castShadow: false },
  );
  print.position.z = -0.005;
  group.add(print);
  const pane = makeMesh(new PlaneGeometry(width - FRAME, height - FRAME), glass('#c9d6e6', 0.06), {
    castShadow: false,
    receiveShadow: false,
  });
  pane.position.z = 0.008;
  group.add(pane);

  group.position.set(POSTER.x, POSTER.y, z);
  // Never quite straight.
  group.rotation.z = -0.012;
  return group;
}
