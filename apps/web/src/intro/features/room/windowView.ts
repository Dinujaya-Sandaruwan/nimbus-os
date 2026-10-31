import {
  Color,
  type ColorRepresentation,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
} from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import { type Daylight, EVENING } from '@/intro/shared/render/daylight';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

const SKY_SIZE: [number, number] = [1024, 512];
const CITY_SIZE: [number, number] = [2048, 512];

/** Deep blue sky with stars and a hazy moon. */
function nightSky(): Texture {
  const [width, height] = SKY_SIZE;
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

/** Clear afternoon sky, paler at the horizon, with a few soft clouds. */
function daySky(): Texture {
  const [width, height] = SKY_SIZE;
  const { canvas, ctx } = createCanvas(width, height);
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#5d8fcc');
  sky.addColorStop(0.6, '#9cbfe2');
  sky.addColorStop(1, '#dbe6ee');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const rng = createRng(78);
  for (let cloud = 0; cloud < 9; cloud++) {
    const cx = rng() * width;
    const cy = height * (0.15 + rng() * 0.45);
    const size = 30 + rng() * 50;
    for (let puff = 0; puff < 14; puff++) {
      const px = cx + (rng() - 0.5) * size * 3.2;
      const py = cy + (rng() - 0.5) * size * 0.6;
      const r = size * (0.4 + rng() * 0.6);
      const gradient = ctx.createRadialGradient(px, py, 0, px, py, r);
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }
  return canvasTexture(canvas);
}

/**
 * Sunset: deep blue overhead going through lilac to a peach glow at the
 * horizon, the sun low and soft, and thin clouds lit from below.
 */
function eveningSky(): Texture {
  const [width, height] = SKY_SIZE;
  const { canvas, ctx } = createCanvas(width, height);
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#26305a');
  sky.addColorStop(0.35, '#5a4f80');
  sky.addColorStop(0.58, '#b8708a');
  sky.addColorStop(0.78, '#f09a74');
  sky.addColorStop(1, '#ffcf8a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const rng = createRng(79);
  // The first stars, only where the sky is already dark.
  for (let i = 0; i < 40; i++) {
    const y = rng() * height * 0.25;
    ctx.fillStyle = `rgba(235, 232, 255, ${0.15 + rng() * 0.35 * (1 - y / (height * 0.25))})`;
    ctx.beginPath();
    ctx.arc(rng() * width, y, rng() * 0.8 + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Low sun with a wide warm glow, where the moon is at night.
  const sx = width * 0.46;
  const sy = height * 0.66;
  const glowSize = 220;
  const halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, glowSize);
  halo.addColorStop(0, 'rgba(255, 214, 150, 0.85)');
  halo.addColorStop(0.25, 'rgba(255, 170, 110, 0.35)');
  halo.addColorStop(1, 'rgba(255, 150, 110, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - glowSize, sy - glowSize, glowSize * 2, glowSize * 2);
  ctx.fillStyle = '#fff1d0';
  ctx.beginPath();
  ctx.arc(sx, sy, 15, 0, Math.PI * 2);
  ctx.fill();

  // Long thin clouds, dark lilac on top and lit gold underneath.
  for (let cloud = 0; cloud < 7; cloud++) {
    const cx = rng() * width;
    const cy = height * (0.3 + rng() * 0.32);
    const length = 120 + rng() * 220;
    for (let puff = 0; puff < 16; puff++) {
      const px = cx + (rng() - 0.5) * length;
      const py = cy + (rng() - 0.5) * 8;
      const rx = 30 + rng() * 40;
      const ry = 4 + rng() * 5;
      ctx.fillStyle = 'rgba(92, 70, 110, 0.22)';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 176, 120, 0.22)';
      ctx.beginPath();
      ctx.ellipse(px, py + ry * 0.6, rx * 0.8, ry * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvasTexture(canvas);
}

interface Building {
  x: number;
  w: number;
  top: number;
  shade: number;
  tone: number;
  roof: boolean;
  /** One value per window: lit at night above 0.72, and how brightly. */
  windows: { col: number; row: number; lit: number; level: number }[];
}

/** The flats across the street, laid out once so night and day show the same block. */
function cityLayout(): Building[] {
  const [width, height] = CITY_SIZE;
  const rng = createRng(91);
  const buildings: Building[] = [];
  let x = 0;
  while (x < width) {
    const w = 90 + rng() * 170;
    const top = height * (0.12 + rng() * 0.18);
    const building: Building = {
      x,
      w,
      top,
      shade: 22 + Math.floor(rng() * 14),
      tone: rng(),
      roof: rng() > 0.5,
      windows: [],
    };
    const cols = Math.floor(w / 28);
    for (let row = top + 18; row < height - 20; row += 34) {
      for (let col = 0; col < cols; col++) {
        building.windows.push({ col, row, lit: rng(), level: rng() });
      }
    }
    buildings.push(building);
    x += w + 6 + rng() * 30;
  }
  return buildings;
}

/** Dark blocks against the sky with a few warm windows still lit. */
function nightCity(buildings: Building[]): Texture {
  const { canvas, ctx } = createCanvas(...CITY_SIZE);
  const height = CITY_SIZE[1];
  for (const b of buildings) {
    ctx.fillStyle = `rgb(${b.shade}, ${b.shade + 4}, ${b.shade + 16})`;
    ctx.fillRect(b.x, b.top, b.w, height - b.top);
    if (b.roof) ctx.fillRect(b.x + b.w * 0.2, b.top - 14, 18, 14);
    for (const win of b.windows) {
      if (win.lit > 0.72) {
        ctx.fillStyle = win.lit > 0.95 ? '#9fb8ff' : '#ffc777';
        ctx.globalAlpha = 0.55 + win.level * 0.35;
      } else {
        ctx.fillStyle = '#2a3048';
        ctx.globalAlpha = 1;
      }
      ctx.fillRect(b.x + 8 + win.col * 28, win.row, 14, 18);
    }
    ctx.globalAlpha = 1;
  }
  return canvasTexture(canvas);
}

/** Concrete, brick and render facades in daylight, the glass reflecting the sky. */
function dayCity(buildings: Building[]): Texture {
  const { canvas, ctx } = createCanvas(...CITY_SIZE);
  const height = CITY_SIZE[1];
  const facades = ['#b7b0a4', '#a5806a', '#c8c2b5', '#9097a0', '#b99f86'];
  for (const b of buildings) {
    const facade = facades[Math.floor(b.tone * facades.length)] ?? '#b7b0a4';
    const body = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
    body.addColorStop(0, facade);
    body.addColorStop(1, shadeOf(facade, 0.82));
    ctx.fillStyle = body;
    ctx.fillRect(b.x, b.top, b.w, height - b.top);
    // Parapet catching the light.
    ctx.fillStyle = shadeOf(facade, 1.12);
    ctx.fillRect(b.x, b.top, b.w, 5);
    if (b.roof) {
      ctx.fillStyle = shadeOf(facade, 0.7);
      ctx.fillRect(b.x + b.w * 0.2, b.top - 14, 18, 14);
    }
    for (const win of b.windows) {
      const wx = b.x + 8 + win.col * 28;
      ctx.fillStyle = shadeOf(facade, 0.68);
      ctx.fillRect(wx - 1, win.row - 1, 16, 21);
      const pane = ctx.createLinearGradient(0, win.row, 0, win.row + 18);
      const bright = 0.75 + win.level * 0.4;
      pane.addColorStop(0, shadeOf('#8fa7c2', bright));
      pane.addColorStop(1, shadeOf('#4a5a6e', bright));
      ctx.fillStyle = pane;
      ctx.fillRect(wx, win.row, 14, 18);
      // Some blinds half down.
      if (win.lit > 0.8) {
        ctx.fillStyle = '#d8d2c4';
        ctx.fillRect(wx, win.row, 14, 6 + win.level * 8);
      }
    }
  }
  return canvasTexture(canvas);
}

/**
 * Dusk: the facades in shadow against the bright sky, their tops caught by
 * the last of the sun, the glass showing the sunset, and the first lights on.
 */
function eveningCity(buildings: Building[]): Texture {
  const { canvas, ctx } = createCanvas(...CITY_SIZE);
  const height = CITY_SIZE[1];
  const facades = ['#6e5a62', '#6a4c4a', '#7a6a6c', '#5a5868', '#735e58'];
  for (const b of buildings) {
    const facade = facades[Math.floor(b.tone * facades.length)] ?? '#6e5a62';
    const body = ctx.createLinearGradient(0, b.top, 0, height);
    body.addColorStop(0, shadeOf(facade, 1.15));
    body.addColorStop(1, shadeOf(facade, 0.6));
    ctx.fillStyle = body;
    ctx.fillRect(b.x, b.top, b.w, height - b.top);
    // Parapet catching the sunset.
    ctx.fillStyle = '#e8a070';
    ctx.fillRect(b.x, b.top, b.w, 4);
    if (b.roof) {
      ctx.fillStyle = shadeOf(facade, 0.75);
      ctx.fillRect(b.x + b.w * 0.2, b.top - 14, 18, 14);
      ctx.fillStyle = '#e8a070';
      ctx.fillRect(b.x + b.w * 0.2, b.top - 14, 18, 2);
    }
    for (const win of b.windows) {
      const wx = b.x + 8 + win.col * 28;
      ctx.fillStyle = shadeOf(facade, 0.7);
      ctx.fillRect(wx - 1, win.row - 1, 16, 21);
      if (win.lit > 0.6) {
        ctx.fillStyle = win.lit > 0.95 ? '#b8c4ff' : '#ffc27a';
        ctx.globalAlpha = 0.6 + win.level * 0.35;
      } else {
        // Unlit glass shows the sky: warm low down, lilac higher up.
        const pane = ctx.createLinearGradient(0, win.row, 0, win.row + 18);
        pane.addColorStop(0, shadeOf('#b88a9a', 0.7 + win.level * 0.4));
        pane.addColorStop(1, shadeOf('#6a5470', 0.7 + win.level * 0.4));
        ctx.fillStyle = pane;
      }
      ctx.fillRect(wx, win.row, 14, 18);
      ctx.globalAlpha = 1;
    }
  }
  return canvasTexture(canvas);
}

function shadeOf(hex: string, factor: number): string {
  const color = new Color(hex);
  const r = Math.min(255, Math.round(color.r * 255 * factor));
  const g = Math.min(255, Math.round(color.g * 255 * factor));
  const b = Math.min(255, Math.round(color.b * 255 * factor));
  return `rgb(${r}, ${g}, ${b})`;
}

interface Looks<T> {
  night: T;
  evening: T;
  day: T;
}

/**
 * Unlit picture that fades from its night texture through its evening one
 * to its day one. A cut-out keeps the skyline from sorting behind the glass.
 */
function crossfade(
  maps: Looks<Texture>,
  tint: Looks<ColorRepresentation>,
  cutout: boolean,
): { material: ShaderMaterial; daylight: Daylight } {
  const tints = {
    night: new Color(tint.night),
    evening: new Color(tint.evening),
    day: new Color(tint.day),
  };
  const material = new ShaderMaterial({
    uniforms: {
      nightMap: { value: maps.night },
      eveningMap: { value: maps.evening },
      dayMap: { value: maps.day },
      amount: { value: 0 },
      tint: { value: tints.night.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D nightMap;
      uniform sampler2D eveningMap;
      uniform sampler2D dayMap;
      uniform float amount;
      uniform vec3 tint;
      varying vec2 vUv;
      void main() {
        vec4 dusk = texture2D(eveningMap, vUv);
        vec4 color = amount < ${EVENING.toFixed(2)}
          ? mix(texture2D(nightMap, vUv), dusk, amount / ${EVENING.toFixed(2)})
          : mix(dusk, texture2D(dayMap, vUv), (amount - ${EVENING.toFixed(2)}) / ${(1 - EVENING).toFixed(2)});
        ${cutout ? 'if (color.a < 0.5) discard;' : ''}
        gl_FragColor = vec4(color.rgb * tint, 1.0);
      }`,
  });
  const uniforms = material.uniforms as {
    amount: { value: number };
    tint: { value: Color };
  };
  return {
    material,
    daylight: (t) => {
      uniforms.amount.value = t;
      const [from, to, k] =
        t <= EVENING
          ? [tints.night, tints.evening, t / EVENING]
          : [tints.evening, tints.day, (t - EVENING) / (1 - EVENING)];
      uniforms.tint.value.copy(from).lerp(to, k);
    },
  };
}

/**
 * What the window looks out on: a city block across the street in front of
 * a far sky, at night, at dusk or by day. Two layers, so the view shifts as the
 * camera moves.
 */
export function buildWindowView(): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'window-view';
  const face = (mesh: Mesh) => {
    mesh.rotation.y = Math.PI / 2;
    return mesh;
  };

  // Day values go past 1 so the sky outside reads as brighter than the room.
  const sky = crossfade(
    { night: nightSky(), evening: eveningSky(), day: daySky() },
    { night: '#b8bed0', evening: '#ffffff', day: '#ffffff' },
    false,
  );
  const skyMesh = face(new Mesh(new PlaneGeometry(48, 20), sky.material));
  skyMesh.position.set(ROOM.minX - 12, WINDOW.y + 4, WINDOW.z);
  group.add(skyMesh);

  const layout = cityLayout();
  const city = crossfade(
    { night: nightCity(layout), evening: eveningCity(layout), day: dayCity(layout) },
    { night: '#d0d0d0', evening: '#e6dcdc', day: '#ffffff' },
    true,
  );
  const cityMesh = face(new Mesh(new PlaneGeometry(32, 8), city.material));
  cityMesh.position.set(ROOM.minX - 6, WINDOW.y - 2, WINDOW.z);
  group.add(cityMesh);

  return {
    group,
    daylight: (t) => {
      sky.daylight(t);
      city.daylight(t);
    },
  };
}
