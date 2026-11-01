import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  Vector3,
} from 'three';

import type { Daylight } from '@/intro/shared/render/daylight';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

import { colorKeys, levelKeys, outsideGain } from './windowViewKeys';

/** A direction out of the window (which faces -x), from its bearing and height in radians. */
export function outward(bearing: number, elevation: number): Vector3 {
  return new Vector3(
    -Math.cos(elevation) * Math.cos(bearing),
    Math.sin(elevation),
    Math.cos(elevation) * Math.sin(bearing),
  );
}

/** Low over the rooftops, a little right of straight out, where most of the room can see it. */
export const MOON = outward(0.2, 0.135);
/** The setting sun sits just above the far skyline, a little left of the moon. */
const SUN = outward(0.1, 0.06);

/** Moon and sun radius in radians; about twice the real size, so the face reads. */
const DISC = 0.0115;

/**
 * Three tileable fractal noises (red, green, blue) for clouds: puffy, fine
 * and broad. Sampled in the shader through a flat cloud deck, so the clouds
 * shrink and crowd together towards the horizon like real ones.
 */
function cloudNoise(): DataTexture {
  const size = 256;
  const fields = [
    fbm(size, { cellsX: 4, octaves: 6, gain: 0.52, seed: 301 }),
    fbm(size, { cellsX: 8, octaves: 5, gain: 0.55, seed: 302 }),
    fbm(size, { cellsX: 2, octaves: 5, gain: 0.5, seed: 303 }),
  ];
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round((fields[c]?.[i] ?? 0) * 255);
    data[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The moon's face: pale grey highlands, the dark seas roughly where they
 * are on the real moon, and a few bright young craters with faint rays.
 */
function moonFace(): Texture {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  const grain = fbm(size, { cellsX: 6, octaves: 6, gain: 0.55, seed: 311 });
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 188 + ((grain[i] ?? 0.5) - 0.5) * 70;
    image.data[i * 4] = v;
    image.data[i * 4 + 1] = v - 2;
    image.data[i * 4 + 2] = v - 8;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);

  const rng = createRng(312);
  // Seas as clusters of soft blotches, centred where the real ones lie (x, y, size, darkness).
  const seas: [number, number, number, number][] = [
    [0.37, 0.3, 0.14, 0.5], // Imbrium
    [0.58, 0.33, 0.09, 0.45], // Serenitatis
    [0.66, 0.46, 0.11, 0.5], // Tranquillitatis
    [0.77, 0.38, 0.06, 0.4], // Crisium
    [0.25, 0.5, 0.17, 0.42], // Procellarum
    [0.42, 0.62, 0.08, 0.35], // Nubium
    [0.6, 0.6, 0.07, 0.38], // Nectaris
    [0.5, 0.45, 0.06, 0.3], // Vaporum
  ];
  for (const [sx, sy, sr, dark] of seas) {
    for (let blot = 0; blot < 14; blot++) {
      const x = (sx + (rng() - 0.5) * sr * 1.3) * size;
      const y = (sy + (rng() - 0.5) * sr * 1.3) * size;
      const r = sr * size * (0.35 + rng() * 0.45);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(78, 80, 84, ${dark * 0.42})`);
      g.addColorStop(0.6, `rgba(78, 80, 84, ${dark * 0.25})`);
      g.addColorStop(1, 'rgba(78, 80, 84, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  // Small craters: a dark floor and a lit rim.
  for (let i = 0; i < 70; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() ** 3 * 6;
    ctx.fillStyle = 'rgba(60, 60, 64, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 235, 230, 0.25)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(x - 0.4, y - 0.4, r, Math.PI * 0.9, Math.PI * 1.9);
    ctx.stroke();
  }
  // Tycho and Copernicus: bright spots with faint rays.
  for (const [cx, cy, rays] of [
    [0.44, 0.83, 16],
    [0.36, 0.48, 9],
  ] as const) {
    const x = cx * size;
    const y = cy * size;
    ctx.strokeStyle = 'rgba(240, 240, 235, 0.07)';
    ctx.lineWidth = 2;
    for (let i = 0; i < rays; i++) {
      const a = rng() * Math.PI * 2;
      const length = size * (0.12 + rng() * 0.3);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * length, y + Math.sin(a) * length);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(250, 250, 245, 0.75)';
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(canvas);
}

const VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

/*
 * Everything is worked out from the direction looked in, not from where the
 * plane is, so the sky stays put at infinity while the city layers in front
 * of it slide past as the camera moves.
 */
const FRAGMENT = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 cityGlow;
  uniform vec3 sunGlow;
  uniform vec3 sunDir;
  uniform float sunAmount;
  uniform vec3 moonDir;
  uniform float moonAmount;
  uniform vec3 moonLight;
  uniform float stars;
  uniform sampler2D noiseMap;
  uniform sampler2D moonMap;
  uniform float puffy;
  uniform vec3 puffyLit;
  uniform vec3 puffyShade;
  uniform float streaks;
  uniform vec3 streakLit;
  uniform vec3 streakShade;
  uniform float drift;
  uniform float gain;
  varying vec3 vWorld;

  const float DISC = ${DISC.toFixed(4)};

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  /* Where the eye lands on a disc around dir: x right, y up, 1 at the rim. */
  vec2 onDisc(vec3 dir, vec3 centre) {
    vec3 right = normalize(cross(centre, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(right, centre);
    return vec2(dot(dir, right), dot(dir, up)) / DISC;
  }

  void main() {
    vec3 dir = normalize(vWorld - cameraPosition);
    float e = dir.y;
    float above = max(e, 0.0);

    // Base gradient: pale and thick at the horizon, deeper overhead.
    vec3 color = mix(horizon, zenith, pow(smoothstep(-0.04, 0.55, e), 0.5));
    // Light pollution at night, a warm band low down at dusk.
    color += cityGlow * exp(-above * 9.0);
    float toSun = max(dot(dir, sunDir), 0.0);
    color += sunGlow * (pow(toSun, 160.0) * 0.8 + pow(toSun, 16.0) * 0.22 * exp(-above * 6.0));

    // Stars: a sparse, mostly faint scatter, lost in the haze near the horizon.
    if (stars > 0.0) {
      vec2 grid = vec2(atan(dir.z, -dir.x), asin(e)) * 240.0;
      vec2 cell = floor(grid);
      float pick = hash(cell);
      if (pick > 0.988) {
        vec2 at = vec2(hash(cell + 3.1), hash(cell + 7.7)) * 0.6 + 0.2;
        float d = length(fract(grid) - at);
        float bright = pow(hash(cell + 1.3), 3.0) * 0.55 + 0.06;
        float tint = hash(cell + 9.2);
        vec3 starColor = mix(vec3(1.0, 0.86, 0.72), vec3(0.8, 0.88, 1.0), tint);
        color += starColor * bright * exp(-d * d * 40.0) * stars * smoothstep(0.03, 0.3, e);
      }
    }

    // The moon: a gibbous face lit from the right, with a soft halo.
    vec2 m = onDisc(dir, moonDir);
    float mr = length(m);
    float moonAngle = acos(clamp(dot(dir, moonDir), -1.0, 1.0));
    color += moonLight * (exp(-moonAngle / 0.02) * 0.22 + exp(-moonAngle / 0.11) * 0.08) * moonAmount;
    if (mr < 1.1 && dot(dir, moonDir) > 0.0) {
      vec3 n = vec3(m, sqrt(max(1.0 - mr * mr, 0.0)));
      float lit = smoothstep(-0.12, 0.18, dot(n, normalize(vec3(0.62, 0.12, 0.78))));
      vec3 face = texture2D(moonMap, m * 0.5 + 0.5).rgb;
      vec3 moon = face * moonLight * mix(0.05, 1.0, lit) * (0.9 + 0.1 * n.z);
      color = mix(color, moon, (1.0 - smoothstep(0.93, 1.02, mr)) * moonAmount);
    }

    // The setting sun, a little squashed by the thick air low down.
    vec2 s = onDisc(dir, sunDir) * vec2(1.0, 1.12);
    float sr = length(s);
    if (sunAmount > 0.0 && sr < 1.2 && dot(dir, sunDir) > 0.0) {
      vec3 disc = mix(vec3(1.25, 0.72, 0.38), vec3(1.4, 1.05, 0.7), 1.0 - sr * sr);
      color = mix(color, disc, (1.0 - smoothstep(0.92, 1.03, sr)) * sunAmount);
    }

    // Clouds on a flat deck overhead: big and close up high, small and
    // crowded near the horizon.
    float lift = max(e, 0.012);
    vec2 deck = vec2(dir.z, -dir.x) / lift;
    float fade = smoothstep(0.0, 0.06, e);

    // Fair-weather heaps: bright edges, slightly grey middles.
    vec2 pp = deck * 0.07 + vec2(drift, 0.0);
    float pn = texture2D(noiseMap, pp).r * 0.7 + texture2D(noiseMap, pp * 3.3).g * 0.3;
    float cover = 0.6 - puffy * 0.12;
    float pd = smoothstep(cover, cover + 0.2, pn) * fade * step(0.001, puffy);
    float core = smoothstep(cover + 0.05, cover + 0.3, pn);
    vec3 heap = mix(puffyLit, puffyShade, core * 0.8);
    heap = mix(heap, horizon, exp(-above * 14.0) * 0.55);
    color = mix(color, heap, pd);

    // Long thin streaks: lit from below by the low sun at dusk, by the city at night.
    vec2 sp = deck * vec2(0.012, 0.11) + vec2(drift * 0.5, 0.31);
    float sn = texture2D(noiseMap, sp).b * 0.65 + texture2D(noiseMap, sp * vec2(4.0, 2.0)).g * 0.35;
    float sd = smoothstep(0.56, 0.76, sn) * fade * streaks * (1.0 - smoothstep(0.06, 0.42, e));
    float under = clamp(pow(toSun, 3.0) + 0.45 * exp(-above * 12.0), 0.0, 1.0);
    vec3 streak = mix(streakShade, streakLit, under * (1.0 - smoothstep(0.55, 0.8, sn) * 0.4));
    color = mix(color, streak, sd * 0.85);

    gl_FragColor = vec4(color * gain, 1.0);
  }`;

/**
 * The sky outside: a painted gradient for night, dusk and day with stars,
 * the moon, the setting sun and two kinds of cloud, all drawn per pixel so
 * they stay crisp however the camera looks out.
 */
export function buildSkyMaterial(): {
  material: ShaderMaterial;
  daylight: Daylight;
  tick: (seconds: number) => void;
} {
  const zenith = colorKeys({ night: '#03060f', evening: '#2a3463', day: '#3f74c4' }, 1.0);
  const horizon = colorKeys({ night: '#0f1628', evening: '#e39a7c', day: '#bcd3ea' }, 1.0);
  const cityGlow = colorKeys({ night: '#3a2a22', evening: '#3a2020', day: '#000000' }, 0.3);
  const sunGlow = colorKeys({ night: '#000000', evening: '#ffb070', day: '#000000' }, 1.0);
  const puffyLit = colorKeys({ night: '#2a2d3a', evening: '#e7b3a4', day: '#ffffff' }, 1.05);
  const puffyShade = colorKeys({ night: '#14171f', evening: '#7a6378', day: '#a9b6c8' }, 1.0);
  const streakLit = colorKeys({ night: '#2e2c36', evening: '#ffb27a', day: '#f4f6fa' }, 1.0);
  const streakShade = colorKeys({ night: '#151824', evening: '#6b4d6a', day: '#d6e0ec' }, 1.0);
  const moonAmount = levelKeys({ night: 1, evening: 0, day: 0 });
  const sunAmount = levelKeys({ night: 0, evening: 1, day: 0 });
  const stars = levelKeys({ night: 1, evening: 0.25, day: 0 });
  const puffy = levelKeys({ night: 0.35, evening: 0.15, day: 1 });
  const streaks = levelKeys({ night: 0.3, evening: 0.8, day: 0.35 });

  const uniforms = {
    zenith: { value: new Color() },
    horizon: { value: new Color() },
    cityGlow: { value: new Color() },
    sunGlow: { value: new Color() },
    sunDir: { value: SUN.clone() },
    sunAmount: { value: 0 },
    moonDir: { value: MOON.clone() },
    moonAmount: { value: 1 },
    moonLight: { value: new Color('#e9ecf2').multiplyScalar(0.85) },
    stars: { value: 1 },
    noiseMap: { value: cloudNoise() },
    moonMap: { value: moonFace() },
    puffy: { value: 0 },
    puffyLit: { value: new Color() },
    puffyShade: { value: new Color() },
    streaks: { value: 0 },
    streakLit: { value: new Color() },
    streakShade: { value: new Color() },
    drift: { value: 0 },
    gain: { value: 1 },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });

  return {
    material,
    daylight: (t) => {
      zenith(t, uniforms.zenith.value);
      horizon(t, uniforms.horizon.value);
      cityGlow(t, uniforms.cityGlow.value);
      sunGlow(t, uniforms.sunGlow.value);
      puffyLit(t, uniforms.puffyLit.value);
      puffyShade(t, uniforms.puffyShade.value);
      streakLit(t, uniforms.streakLit.value);
      streakShade(t, uniforms.streakShade.value);
      uniforms.moonAmount.value = moonAmount(t);
      uniforms.sunAmount.value = sunAmount(t);
      uniforms.stars.value = stars(t);
      uniforms.puffy.value = puffy(t);
      uniforms.streaks.value = streaks(t);
      uniforms.gain.value = outsideGain(t);
    },
    // The clouds drift by about a cloud's width every few minutes.
    tick: (seconds) => {
      uniforms.drift.value = (seconds * 0.0012) % 2;
    },
  };
}
