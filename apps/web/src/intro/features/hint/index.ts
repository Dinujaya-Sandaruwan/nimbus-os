import { Group, type Mesh, MeshStandardMaterial, PlaneGeometry, type Vector3 } from 'three';

import { DESK, MONITOR, ROOM, SCONCE, TOWER } from '@/intro/shared/layout';
import { makeMesh } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** Texture pixels per metre of wall. */
const PPM = 900;
/**
 * In front of the wall: past the wall-wear decal (1.5 mm), so the two never
 * z-fight, and close enough that nobody can see the gap.
 */
const LIFT = 0.004;
/** The note is written slightly uphill, as a hand writes on a wall. */
const TILT = (-3 * Math.PI) / 180;
/** Height of line one's letters (em), in metres; line two is a touch larger. */
const EM = 0.095;
/** How long the words take to appear, then the arrow, in seconds. */
const WRITE = 1.1;
const ARROW = 0.45;
/** Fade in and out, in seconds. */
const FADE = 0.45;

interface Point {
  x: number;
  y: number;
}

/**
 * The wall patch the note is written on, in metres: over the monitor's right
 * half (clear of its webcam), under the shelf, reaching in under the sconce's
 * shade, its bottom just over the tower's top so the arrow can reach down to
 * the power button on the tower's front.
 */
const PATCH = {
  left: MONITOR.x + 0.2,
  right: SCONCE.x + 0.04,
  bottom: DESK.topY + TOWER.height + 0.01,
  top: DESK.topY + TOWER.height + 0.44,
};

/**
 * "Click here to turn on the computer", chalked on the back wall above the
 * PC with an arrow curving down to the power button. It is a decal, not a
 * screen overlay: it foreshortens with the wall from any angle, the monitor
 * and shelf hide it like anything else on the wall, and the room's own light
 * falls on it, so it is never brighter than chalk would be.
 *
 * The button is on the tower's front, well in front of the wall, so the arrow
 * aims where the button lands on the wall as seen from `eye` (the resting
 * camera): from there its tip sits just over the tower, right above the
 * button, and its head points straight at it.
 */
export function createHint(button: Vector3, eye: Vector3) {
  const width = PATCH.right - PATCH.left;
  const height = PATCH.top - PATCH.bottom;
  const w = Math.round(width * PPM);
  const h = Math.round(height * PPM);
  /** Wall metres to canvas pixels (canvas y runs down). */
  const at = (p: Point): Point => ({ x: (p.x - PATCH.left) * PPM, y: (PATCH.top - p.y) * PPM });

  const aim = onWall(button, eye);
  // Just over the tower's top, in line with the button, kept inside the patch.
  const tip = at({
    x: Math.min(Math.max(aim.x, PATCH.left + 0.3), PATCH.right - 0.06),
    y: PATCH.bottom + 0.022,
  });
  // The words end a hand's width short of the arrow's tip, leaving it room to curve.
  const words = drawWords(w, h, at, tip.x - EM * PPM * 0.9);
  const arrow = drawArrow(w, h, words.end, tip, at(aim));
  const shown = createCanvas(w, h);
  const texture = canvasTexture(shown.canvas);

  const material = new MeshStandardMaterial({
    map: texture,
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh: Mesh = makeMesh(new PlaneGeometry(width, height), material, {
    castShadow: false,
  });
  mesh.name = 'chalk-hint';
  mesh.position.set(PATCH.left + width / 2, PATCH.bottom + height / 2, ROOM.backZ + LIFT);
  mesh.renderOrder = 1;
  mesh.visible = false;
  const group = new Group();
  group.name = 'hint';
  group.add(mesh);

  /** Seconds since writing began; negative until `draw`. */
  let clock = -1;
  let painted = -1;
  let fade = 0;
  let emphasis = false;

  /** Writes the words left to right, then the arrow, as far as `t` seconds in. */
  function paint(t: number) {
    const { ctx } = shown;
    ctx.clearRect(0, 0, w, h);
    const reach = Math.min(t / WRITE, 1);
    if (reach >= 1) {
      // Written: the whole note, with no edge left to fade its last letters.
      ctx.drawImage(words.canvas, 0, 0);
    } else if (reach > 0) {
      // A soft edge travelling across the words, like the chalk moving.
      const edge = words.right * reach;
      ctx.save();
      ctx.drawImage(words.canvas, 0, 0);
      ctx.globalCompositeOperation = 'destination-in';
      const mask = ctx.createLinearGradient(edge - 60, 0, edge + 1, 0);
      mask.addColorStop(0, 'rgba(0,0,0,1)');
      mask.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    const point = Math.min(Math.max((t - WRITE) / ARROW, 0), 1);
    if (point > 0) {
      ctx.globalAlpha = point;
      ctx.drawImage(arrow, 0, 0);
      ctx.globalAlpha = 1;
    }
    texture.needsUpdate = true;
  }

  return {
    group,
    /** Starts writing the note on the wall. */
    draw(): void {
      if (clock < 0) clock = 0;
    },
    /**
     * Rubs the note in or out; it shows only while the room is waiting to be
     * used. True while it is still being written or fading.
     */
    update(dt: number, visible: boolean): boolean {
      if (clock < 0) return false;
      clock += dt;
      const done = clock >= WRITE + ARROW;
      if (!done || painted < WRITE + ARROW) {
        paint(Math.min(clock, WRITE + ARROW));
        painted = clock;
      }
      fade = Math.min(Math.max(fade + (visible ? dt : -dt) / FADE, 0), 1);
      material.opacity = fade * (emphasis ? 1 : 0.88);
      mesh.visible = fade > 0;
      return painted < WRITE + ARROW || fade !== (visible ? 1 : 0);
    },
    /** Firmer chalk while the pointer is on the power button. */
    setEmphasis(value: boolean): void {
      emphasis = value;
    },
    dispose(): void {
      mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

const INK = '#e9e5dc';

/** Knocks tiny specks out of everything drawn so far: chalk skips over paint. */
function grain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const rng = createRng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const count = Math.round((w * h) / 9);
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = 0.25 + rng() * 0.75;
    const size = 0.8 + rng() * 1.8;
    ctx.fillRect(rng() * w, rng() * h, size, size * (0.5 + rng()));
  }
  ctx.restore();
}

/** Chalk lettering: a few slightly offset passes, so the pressure looks uneven. */
function chalkText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  rng: () => number,
) {
  for (let pass = 0; pass < 4; pass++) {
    ctx.globalAlpha = pass === 0 ? 0.8 : 0.32;
    ctx.fillText(text, x + (rng() - 0.5) * 2.2, y + (rng() - 0.5) * 2.2);
  }
  ctx.globalAlpha = 1;
}

/** A chalk line along a quadratic curve: several thin wobbly passes. */
function chalkCurve(
  ctx: CanvasRenderingContext2D,
  from: Point,
  control: Point,
  to: Point,
  width: number,
  rng: () => number,
) {
  for (let pass = 0; pass < 4; pass++) {
    const j = () => (rng() - 0.5) * width * 0.5;
    ctx.globalAlpha = pass === 0 ? 0.85 : 0.35;
    ctx.lineWidth = width * (0.7 + rng() * 0.45);
    ctx.beginPath();
    ctx.moveTo(from.x + j(), from.y + j());
    ctx.quadraticCurveTo(control.x + j() * 2, control.y + j() * 2, to.x + j(), to.y + j());
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function prepare(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.textBaseline = 'alphabetic';
}

const FONT = "Caveat, 'Segoe Print', cursive";

/**
 * The two lines of words and their underline, ending left of `limit` (canvas
 * pixels): if the hand font is missing and a wider one stands in, the words
 * shrink to fit rather than run off the wall patch. Returns where they end.
 */
function drawWords(w: number, h: number, at: (p: Point) => Point, limit: number) {
  const { canvas, ctx } = createCanvas(w, h);
  prepare(ctx);
  const rng = createRng(17);
  const one = 'Click here to';
  const two = 'turn on the computer';

  // Line two's baseline start, in wall metres, under line one and indented.
  const origin = at({ x: PATCH.left + 0.04, y: PATCH.bottom + 0.125 });
  // Everything below scales with the letter size, so measure once at full
  // size and shrink the lot if line two would end past the limit.
  const full = EM * PPM;
  ctx.font = `700 ${full * 1.12}px ${FONT}`;
  const fullTail = full * 0.5 + ctx.measureText(two).width + full * 0.28;
  const sizeOne = full * Math.min(1, (limit - origin.x) / (fullTail * Math.cos(TILT)));
  const sizeTwo = sizeOne * 1.12;

  ctx.translate(origin.x, origin.y);
  ctx.rotate(TILT);
  ctx.font = `700 ${sizeOne}px ${FONT}`;
  chalkText(ctx, one, 0, -sizeOne * 1.12, rng);
  const indent = sizeOne * 0.5;
  ctx.font = `700 ${sizeTwo}px ${FONT}`;
  chalkText(ctx, two, indent, 0, rng);
  const length = ctx.measureText(two).width;
  // Underline right under line two, drooping a little in the middle.
  chalkCurve(
    ctx,
    { x: indent - sizeOne * 0.12, y: sizeOne * 0.2 },
    { x: indent + length * 0.5, y: sizeOne * 0.3 },
    { x: indent + length + sizeOne * 0.1, y: sizeOne * 0.12 },
    sizeOne * 0.055,
    rng,
  );
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  grain(ctx, w, h, 5);

  // Where line two ends, back in canvas pixels, for the arrow to start from.
  const tail = indent + length + sizeOne * 0.28;
  const lift = -sizeOne * 0.3;
  const end = {
    x: origin.x + tail * Math.cos(TILT) - lift * Math.sin(TILT),
    y: origin.y + tail * Math.sin(TILT) + lift * Math.cos(TILT),
  };
  return { canvas, end, right: Math.min(end.x + sizeOne * 0.4, w) };
}

/**
 * An arrow from the end of the words, bowing out to the right and down to
 * `tip`, just above the tower; its last stretch and head line up with `aim`,
 * where the power button lands on the wall from the resting camera, so from
 * there the arrow points straight at the button. All in canvas pixels.
 */
function drawArrow(w: number, h: number, start: Point, tip: Point, aim: Point): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(w, h);
  prepare(ctx);
  const rng = createRng(41);
  const size = EM * PPM;
  // The control point sits back along the line from the button through the
  // tip, so the curve arrives heading at the button.
  const dx = tip.x - aim.x;
  const dy = tip.y - aim.y;
  const away = Math.hypot(dx, dy) || 1;
  const reach = Math.max(Math.abs(tip.y - start.y) * 0.85, size * 0.6);
  const control = { x: tip.x + (dx / away) * reach, y: tip.y + (dy / away) * reach };
  chalkCurve(ctx, start, control, tip, size * 0.085, rng);

  // The head lies along the curve's last stretch.
  const heading = Math.atan2(tip.y - control.y, tip.x - control.x);
  const wing = size * 0.42;
  for (const [turn, scale] of [
    [Math.PI - 0.5, 1],
    [Math.PI + 0.42, 0.9],
  ] as const) {
    const angle = heading + turn;
    const end = {
      x: tip.x + Math.cos(angle) * wing * scale,
      y: tip.y + Math.sin(angle) * wing * scale,
    };
    const mid = { x: (tip.x + end.x) / 2, y: (tip.y + end.y) / 2 };
    chalkCurve(ctx, end, mid, tip, size * 0.08, rng);
  }
  grain(ctx, w, h, 9);
  return canvas;
}

/** Where the line from `eye` through `point` meets the back wall, in wall metres. */
function onWall(point: Vector3, eye: Vector3): Point {
  const t = (ROOM.backZ - eye.z) / (point.z - eye.z);
  return { x: eye.x + (point.x - eye.x) * t, y: eye.y + (point.y - eye.y) * t };
}
