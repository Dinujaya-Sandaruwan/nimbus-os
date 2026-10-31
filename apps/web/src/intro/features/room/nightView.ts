import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** Deep blue sky with stars and a hazy moon. */
function skyTexture(): Texture {
  const width = 1024;
  const height = 512;
  const { canvas, ctx } = createCanvas(width, height);
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#03050d');
  sky.addColorStop(0.55, '#0b1330');
  sky.addColorStop(1, '#2a2f52');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const rng = createRng(77);
  for (let i = 0; i < 260; i++) {
    const y = rng() * height * 0.7;
    ctx.fillStyle = `rgba(225, 232, 255, ${0.25 + rng() * 0.6 * (1 - y / height)})`;
    ctx.beginPath();
    ctx.arc(rng() * width, y, rng() * 1.1 + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Low in the sky so it shows through the window from most of the room.
  const mx = width * 0.5;
  const my = height * 0.6;
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 48);
  halo.addColorStop(0, 'rgba(190, 205, 255, 0.35)');
  halo.addColorStop(1, 'rgba(190, 205, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 48, my - 48, 96, 96);
  ctx.fillStyle = '#e6e9f2';
  ctx.beginPath();
  ctx.arc(mx, my, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(160, 168, 190, 0.35)';
  for (const [dx, dy, r] of [
    [-3, -2, 2.4],
    [2, 2, 1.6],
  ] as const) {
    ctx.beginPath();
    ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(canvas);
}

/** Flats across the street: dark blocks, a few warm windows still lit. */
function cityTexture(): Texture {
  const width = 2048;
  const height = 512;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(91);
  let x = 0;
  while (x < width) {
    const w = 90 + rng() * 170;
    const top = height * (0.12 + rng() * 0.18);
    const shade = 22 + Math.floor(rng() * 14);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 16})`;
    ctx.fillRect(x, top, w, height - top);
    // Rooftop details.
    if (rng() > 0.5) ctx.fillRect(x + w * 0.2, top - 14, 18, 14);
    const cols = Math.floor(w / 28);
    for (let row = top + 18; row < height - 20; row += 34) {
      for (let col = 0; col < cols; col++) {
        const lit = rng();
        if (lit > 0.72) {
          ctx.fillStyle = lit > 0.95 ? '#9fb8ff' : '#ffc777';
          ctx.globalAlpha = 0.55 + rng() * 0.35;
        } else {
          ctx.fillStyle = '#2a3048';
          ctx.globalAlpha = 1;
        }
        ctx.fillRect(x + 8 + col * 28, row, 14, 18);
      }
    }
    ctx.globalAlpha = 1;
    x += w + 6 + rng() * 30;
  }
  return canvasTexture(canvas);
}

/**
 * What the window looks out on: a city block across the street in front of
 * a far sky. Two layers, so the view shifts as the camera moves.
 */
export function buildNightView(): Group {
  const group = new Group();
  group.name = 'night-view';
  const face = (mesh: Mesh) => {
    mesh.rotation.y = Math.PI / 2;
    return mesh;
  };

  const sky = face(
    new Mesh(
      new PlaneGeometry(48, 20),
      new MeshBasicMaterial({ map: skyTexture(), color: '#b8bed0', fog: false }),
    ),
  );
  sky.position.set(ROOM.minX - 12, WINDOW.y + 4, WINDOW.z);
  group.add(sky);

  const city = face(
    new Mesh(
      new PlaneGeometry(32, 8),
      new MeshBasicMaterial({
        map: cityTexture(),
        color: '#d0d0d0',
        // Cut out rather than blended, so it never sorts behind the glass.
        alphaTest: 0.5,
        fog: false,
      }),
    ),
  );
  city.position.set(ROOM.minX - 6, WINDOW.y - 2, WINDOW.z);
  group.add(city);
  return group;
}
