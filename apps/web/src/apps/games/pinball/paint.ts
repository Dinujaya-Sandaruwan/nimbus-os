/**
 * The parts of the Space Pinball table that never move, painted once into
 * layers: the printed playfield with its nebula art, walls and unlit
 * inserts below the ball, and the plastics, apron and glass above it.
 */
import {
  APRON_Y,
  ARCH,
  BUMPER_COLORS,
  BUMPERS,
  HEIGHT,
  LAMPS,
  LANE_GUIDE_TOP,
  LANE_GUIDES,
  LANE_WALL,
  LANE_X,
  LEFT_WALL,
  MISSIONS,
  POSTS,
  RANKS,
  RIGHT_WALL,
  SAUCER,
  SLING_LEFT,
  SLING_RIGHT,
  SPINNER,
  TARGETS,
  WALLS,
  WIDTH,
  type Lamp,
} from './table';
import { glow, paintSpace, polygon, star } from './art';
import { paintLampUnlit } from './sprites';

const LABEL_FONT = '700 7px system-ui, sans-serif';

/** The playfield's outline: side walls joined by the arch. */
export function tablePath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(LEFT_WALL, APRON_Y + 12);
  ctx.lineTo(LEFT_WALL, ARCH.y);
  ctx.arc(ARCH.x, ARCH.y, ARCH.r, Math.PI, Math.PI * 2);
  ctx.lineTo(RIGHT_WALL, APRON_Y + 12);
  ctx.closePath();
}

/* ------------------------------------------------------------- Printing */

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.8, size * 0.2);
  ctx.lineTo(size * 0.3, size * 0.2);
  ctx.lineTo(size * 0.3, size);
  ctx.lineTo(-size * 0.3, size);
  ctx.lineTo(-size * 0.3, size * 0.2);
  ctx.lineTo(-size * 0.8, size * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintPrinting(ctx: CanvasRenderingContext2D): void {
  // Lane floors: the orbit, the plunger lane and the top lanes.
  ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
  ctx.fillRect(LEFT_WALL, 206, 40, 234);
  ctx.fillRect(LANE_WALL, 250, RIGHT_WALL - LANE_WALL, APRON_Y);
  for (let i = 0; i < 3; i++) {
    const x = (LANE_GUIDES[i] ?? 0) + 3;
    ctx.fillStyle = 'rgb(10 20 60 / 0.45)';
    ctx.fillRect(x, LANE_GUIDE_TOP - 6, 44, 44);
  }

  // Chevrons up the orbit lane and the plunger lane.
  ctx.fillStyle = 'rgb(77 255 154 / 0.22)';
  for (let y = 250; y < 430; y += 34) arrow(ctx, 32, y, 7, 0);
  ctx.fillStyle = 'rgb(255 255 255 / 0.12)';
  for (let y = 300; y < 660; y += 44) arrow(ctx, LANE_X, y, 6, 0);
  // Return-lane arrows towards the flippers.
  ctx.fillStyle = 'rgb(255 255 255 / 0.16)';
  arrow(ctx, 56, 586, 6, Math.PI);
  arrow(ctx, 344, 586, 6, Math.PI);

  ctx.font = '800 7px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgb(255 255 255 / 0.4)';
  ctx.save();
  ctx.translate(LANE_X, 620);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('LAUNCH', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(26, 340);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = 'rgb(77 255 154 / 0.5)';
  ctx.fillText('ORBIT', 0, 0);
  ctx.restore();

  // Labels by the inserts.
  ctx.font = LABEL_FONT;
  ctx.fillStyle = 'rgb(210 190 255 / 0.75)';
  LAMPS.missions.forEach((lamp, i) => ctx.fillText(MISSIONS[i]?.short ?? '', lamp.x, lamp.y + 15));
  ctx.textAlign = 'right';
  LAMPS.ranks.forEach((lamp, i) => {
    ctx.fillStyle = i < 3 ? 'rgb(150 215 255 / 0.8)' : 'rgb(255 220 140 / 0.85)';
    ctx.fillText(RANKS[i] ?? '', lamp.x - 27, lamp.y + 1);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgb(255 190 220 / 0.7)';
  ctx.fillText('BONUS MULTIPLIER', 200, 506);
  ctx.fillStyle = 'rgb(255 200 150 / 0.7)';
  ctx.fillText('DOCK', LAMPS.dock.x, LAMPS.dock.y + 19);
  ctx.fillStyle = 'rgb(150 240 255 / 0.55)';
  ctx.fillText('ROLLOVERS', 200, 136);

  // The table's name, between the slingshots.
  ctx.save();
  ctx.translate(200, 578);
  ctx.font = 'italic 900 21px system-ui, sans-serif';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgb(20 5 40 / 0.9)';
  ctx.lineWidth = 5;
  ctx.strokeText('SPACE', 0, 0);
  const gold = ctx.createLinearGradient(0, -10, 0, 10);
  gold.addColorStop(0, '#fff3c4');
  gold.addColorStop(0.5, '#ffb938');
  gold.addColorStop(1, '#d9542b');
  ctx.fillStyle = gold;
  ctx.fillText('SPACE', 0, 0);
  ctx.font = '800 9px system-ui, sans-serif';
  ctx.lineWidth = 3;
  ctx.strokeText('P I N B A L L', 0, 17);
  ctx.fillStyle = '#9fe8ff';
  ctx.fillText('P I N B A L L', 0, 17);
  ctx.restore();
}

/* --------------------------------------------------------------- Walls */

function strokeSegments(ctx: CanvasRenderingContext2D, kind: string, dx = 0, dy = 0): void {
  ctx.beginPath();
  for (const wall of WALLS) {
    if (wall.kind !== kind && !(kind === 'rubber' && wall.kind === 'sling')) continue;
    ctx.moveTo(wall.ax + dx, wall.ay + dy);
    ctx.lineTo(wall.bx + dx, wall.by + dy);
  }
  ctx.stroke();
}

function paintWalls(ctx: CanvasRenderingContext2D): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Shadows fall down and to the right, from a light above the backbox.
  ctx.save();
  ctx.filter = 'blur(2px)';
  ctx.strokeStyle = 'rgb(0 0 0 / 0.55)';
  ctx.lineWidth = 8;
  strokeSegments(ctx, 'guide', 2.5, 3.5);
  strokeSegments(ctx, 'rubber', 2.5, 3.5);
  ctx.fillStyle = 'rgb(0 0 0 / 0.55)';
  polygon(ctx, SLING_LEFT);
  ctx.translate(2.5, 3.5);
  ctx.fill();
  ctx.translate(-2.5, -3.5);
  polygon(ctx, SLING_RIGHT);
  ctx.translate(2.5, 3.5);
  ctx.fill();
  ctx.restore();

  // Chrome wire guides.
  ctx.strokeStyle = '#3c4450';
  ctx.lineWidth = 7;
  strokeSegments(ctx, 'guide');
  ctx.strokeStyle = '#aeb9c6';
  ctx.lineWidth = 4.5;
  strokeSegments(ctx, 'guide');
  ctx.strokeStyle = '#f4f8fc';
  ctx.lineWidth = 1.2;
  strokeSegments(ctx, 'guide', -0.8, -0.8);

  // Slingshot bodies under their plastics, and the rubbers round them.
  for (const points of [SLING_LEFT, SLING_RIGHT]) {
    polygon(ctx, points);
    ctx.fillStyle = '#1a1030';
    ctx.fill();
  }
  ctx.strokeStyle = '#0d0d10';
  ctx.lineWidth = 6;
  strokeSegments(ctx, 'rubber');
  ctx.strokeStyle = 'rgb(255 255 255 / 0.2)';
  ctx.lineWidth = 1;
  strokeSegments(ctx, 'rubber', -0.8, -1);

  // Posts at the rubbers' corners.
  const posts = [
    ...SLING_LEFT,
    ...SLING_RIGHT,
    ...POSTS.map((post) => [post.x, post.y]),
    ...LANE_GUIDES.map((x) => [x, 100]),
  ];
  for (const [x = 0, y = 0] of posts) post(ctx, x, y);
}

function post(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#101014';
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  const cap = ctx.createRadialGradient(x - 1, y - 1, 0.3, x, y, 3);
  cap.addColorStop(0, '#ffffff');
  cap.addColorStop(0.5, '#d7dee8');
  cap.addColorStop(1, '#6b7684');
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.arc(x, y, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

/** The outer wall: a chrome lip against dark side rails. */
function paintRails(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  tablePath(ctx);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgb(0 0 0 / 0.6)';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.strokeStyle = '#7f8996';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#e9eef4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/* ---------------------------------------------------------- Playfield */

function paintSaucer(ctx: CanvasRenderingContext2D): void {
  const { x, y, r } = SAUCER;
  const rim = ctx.createRadialGradient(x - 3, y - 3, r * 0.4, x, y, r + 4);
  rim.addColorStop(0, '#dde4ec');
  rim.addColorStop(0.7, '#8792a0');
  rim.addColorStop(1, '#2d333c');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(x, y, r + 4, 0, Math.PI * 2);
  ctx.fill();
  const hole = ctx.createRadialGradient(x + 2, y + 3, 1, x, y, r);
  hole.addColorStop(0, '#000000');
  hole.addColorStop(0.75, '#050409');
  hole.addColorStop(1, '#2a2d38');
  ctx.fillStyle = hole;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function paintBumperBases(ctx: CanvasRenderingContext2D): void {
  BUMPERS.forEach((bumper, i) => {
    const { x, y, r } = bumper;
    glow(ctx, x + 3, y + 5, r + 12, 'rgb(0 0 0 / 0.7)');
    // Translucent skirt round the base.
    ctx.fillStyle = BUMPER_COLORS[i] ?? '#fff';
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(x, y, r + 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgb(255 255 255 / 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  });
}

function paintTargetSlots(ctx: CanvasRenderingContext2D): void {
  for (const target of TARGETS) {
    ctx.fillStyle = '#050407';
    ctx.fillRect(target.ax - 4, target.ay - 3, 8, target.by - target.ay + 6);
    ctx.fillStyle = '#6b7482';
    ctx.fillRect(target.ax + 3.2, target.ay - 3, 1, target.by - target.ay + 6);
  }
}

function paintSpinnerBrackets(ctx: CanvasRenderingContext2D): void {
  const { y, left, right } = SPINNER;
  ctx.fillStyle = '#20242c';
  ctx.fillRect(left + 1, y - 3, 3, 6);
  ctx.fillRect(right - 4, y - 3, 3, 6);
  ctx.strokeStyle = '#c9d2dc';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left + 2, y);
  ctx.lineTo(right - 2, y);
  ctx.stroke();
}

/** The printed, lit-from-below playfield: all of it that stays still. */
export function paintPlayfield(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#0a0a10';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // Side cabinet: brushed dark metal.
  const side = ctx.createLinearGradient(0, 0, WIDTH, 0);
  side.addColorStop(0, '#20232c');
  side.addColorStop(0.03, '#0d0e13');
  side.addColorStop(0.97, '#0d0e13');
  side.addColorStop(1, '#20232c');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  tablePath(ctx);
  ctx.clip();
  paintSpace(ctx);
  paintPrinting(ctx);
  for (const lamp of allLamps()) paintLampUnlit(ctx, lamp);
  paintSaucer(ctx);
  paintBumperBases(ctx);
  paintTargetSlots(ctx);
  paintSpinnerBrackets(ctx);
  paintWalls(ctx);
  // The drain, falling away into darkness behind the flippers.
  const drain = ctx.createLinearGradient(0, APRON_Y - 60, 0, APRON_Y);
  drain.addColorStop(0, 'rgb(0 0 0 / 0)');
  drain.addColorStop(1, 'rgb(0 0 0 / 0.7)');
  ctx.fillStyle = drain;
  ctx.fillRect(0, APRON_Y - 60, WIDTH, 60);
  ctx.restore();
  paintRails(ctx);
}

export function allLamps(): Lamp[] {
  return [
    ...LAMPS.lanes,
    ...LAMPS.targets,
    LAMPS.orbit,
    LAMPS.dock,
    LAMPS.extraBall,
    ...LAMPS.missions,
    ...LAMPS.ranks,
    ...LAMPS.multipliers,
    LAMPS.shootAgain,
  ];
}

/* ---------------------------------------------------------- Top layer */

function plastic(ctx: CanvasRenderingContext2D, points: number[][], color: string): void {
  ctx.save();
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = 'rgb(0 0 0 / 0.45)';
  ctx.translate(3, 5);
  polygon(ctx, points);
  ctx.fill();
  ctx.restore();

  polygon(ctx, points);
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
  // Sheen across the plastic, and a bright cut edge.
  const xs = points.map(([x = 0]) => x);
  const ys = points.map(([, y = 0]) => y);
  const sheen = ctx.createLinearGradient(
    Math.min(...xs),
    Math.min(...ys),
    Math.max(...xs),
    Math.max(...ys),
  );
  sheen.addColorStop(0, 'rgb(255 255 255 / 0.45)');
  sheen.addColorStop(0.4, 'rgb(255 255 255 / 0.05)');
  sheen.addColorStop(1, 'rgb(255 255 255 / 0.18)');
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function shrink(points: number[][], by: number): number[][] {
  const cx = points.reduce((sum, [x = 0]) => sum + x, 0) / points.length;
  const cy = points.reduce((sum, [, y = 0]) => sum + y, 0) / points.length;
  return points.map(([x = 0, y = 0]) => {
    const d = Math.hypot(x - cx, y - cy) || 1;
    return [x + ((cx - x) / d) * by, y + ((cy - y) / d) * by];
  });
}

function paintApron(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.filter = 'blur(4px)';
  ctx.fillStyle = 'rgb(0 0 0 / 0.6)';
  ctx.fillRect(0, APRON_Y - 6, WIDTH, 12);
  ctx.restore();
  const body = ctx.createLinearGradient(0, APRON_Y, 0, HEIGHT);
  body.addColorStop(0, '#3a3f58');
  body.addColorStop(0.08, '#1c1f2e');
  body.addColorStop(1, '#0c0d15');
  ctx.fillStyle = body;
  ctx.fillRect(0, APRON_Y, WIDTH, HEIGHT - APRON_Y);
  ctx.strokeStyle = '#c8d0dc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, APRON_Y + 0.75);
  ctx.lineTo(WIDTH, APRON_Y + 0.75);
  ctx.stroke();
  // The display's bezel.
  const { x, y, w, h } = DMD_BOX;
  ctx.fillStyle = '#050407';
  ctx.beginPath();
  ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Where the dot-matrix display sits on the apron. */
export const DMD_BOX = { x: 18, y: 748, w: 384, h: 48 };

/** What sits above the ball: plastics, lane caps, the apron and glass. */
export function paintTop(ctx: CanvasRenderingContext2D): void {
  ctx.lineJoin = 'round';
  plastic(ctx, shrink(SLING_LEFT, 7), '#18b8e8');
  plastic(ctx, shrink(SLING_RIGHT, 7), '#e83a8c');
  // Star decals on the sling plastics.
  for (const points of [SLING_LEFT, SLING_RIGHT]) {
    const cx = points.reduce((sum, [px = 0]) => sum + px, 0) / 3;
    const cy = points.reduce((sum, [, py = 0]) => sum + py, 0) / 3;
    star(ctx, cx, cy, 6, 'rgb(255 255 255 / 0.8)');
  }

  // Caps over the tops of the lane guides.
  LANE_GUIDES.forEach((x, i) => {
    const cap = [
      [x - 7, LANE_GUIDE_TOP - 4],
      [x + 7, LANE_GUIDE_TOP - 4],
      [x + 4, LANE_GUIDE_TOP + 14],
      [x - 4, LANE_GUIDE_TOP + 14],
    ];
    plastic(ctx, cap, i % 2 ? '#ffb938' : '#7c4dff');
  });
  // A cap on the orbit wall's top.
  plastic(
    ctx,
    [
      [46, 200],
      [58, 200],
      [58, 232],
      [46, 232],
    ],
    '#4dff9a',
  );

  // Plunger housing, where the rod goes under the apron.
  ctx.fillStyle = '#0c0d12';
  ctx.fillRect(LANE_WALL + 1, APRON_Y - 2, RIGHT_WALL - LANE_WALL - 2, 8);
  paintApron(ctx);

  // Glass: a faint reflection of the room across the whole table.
  const glass = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT * 0.6);
  glass.addColorStop(0, 'rgb(255 255 255 / 0.07)');
  glass.addColorStop(0.35, 'rgb(255 255 255 / 0)');
  glass.addColorStop(0.62, 'rgb(255 255 255 / 0)');
  glass.addColorStop(0.7, 'rgb(255 255 255 / 0.04)');
  glass.addColorStop(0.76, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, WIDTH, APRON_Y);
}
