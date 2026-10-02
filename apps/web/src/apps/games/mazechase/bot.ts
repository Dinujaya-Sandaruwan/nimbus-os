/**
 * A computer player for Maze Muncher. Like a seasoned player it knows how
 * each chaser picks its way, so before each junction it plays the next
 * couple of seconds forward in its head for every way it could go: where
 * the chasers would head as it moves, what it would eat and whether it
 * would get out alive. It takes the best of those ways, queuing the turn
 * on the arrow keys as it comes up to the junction, and hunts the chasers
 * while they're frightened. It sees them a beat late, and as it tires it
 * misjudges the gap now and then, so lives are lost and games end.
 */
import { Keys, Stamina, defineBot } from '../engine';
import { DX, DY, reverse, type Dir } from './chasers';
import { BASE_SPEED, type ChaserKind } from './levels';
import { COLS, DOOR_X, DOOR_Y, FRUIT_Y, HALF, ROWS, TILE, heroCanEnter, inTunnel } from './maze';
import { MazeChaseGame } from './model';

/** Seconds of play for slips to double in likelihood. */
const TIRE_AFTER = 50;
/** Seconds between remarks. */
const QUIET = 15;
/** Chance a second, when fresh, of a spell of misjudging the gap. */
const SLIP = 0.01;
/** Seconds the player thinks ahead, when sharp and when careless. */
const LOOK = 2.5;
const CARELESS_LOOK = 1;
/** Seconds per step of the play-through in its head. */
const DT = 1 / 16;
/** Junctions it weighs ahead before going for the nearest pellet. */
const DEPTH = 3;
/** How close a chaser catches the Muncher, in tiles, as the model's. */
const REACH = 10 / TILE;
/** Tiles more it keeps clear, when sharp and when careless. */
const WARY = 0.4;
const CARELESS_WARY = -0.15;
/** How close to the tile's centre the Muncher can still turn, as the model's. */
const CORNER = 5;
/** Updates between fresh plans. */
const REPLAN = 30;
/** Seconds before the Muncher turns round again, unless it must. */
const SETTLE = 0.4;
/** Points a way back has to win by before the Muncher turns round for it. */
const DITHER = 4;
/** The order a chaser weighs its ways in, as the model's. */
const PREFERENCE = [3, 2, 1, 0] as const;
const ARROWS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'] as const;

// The maze as a graph of tiles. The tunnel's off-screen tile is column COLS.
const W = COLS + 1;
const N = W * ROWS;
const wrap = (col: number) => ((col % W) + W) % W;
const tileOf = (col: number, row: number) => row * W + wrap(col);
const open = (col: number, row: number) => heroCanEnter(wrap(col), row);
const FRUIT_ROW = Math.floor(FRUIT_Y / TILE);
/** The two tiles the fruit can be eaten from. */
const FRUIT_TILES = [tileOf(DOOR_X / TILE - 1, FRUIT_ROW), tileOf(DOOR_X / TILE, FRUIT_ROW)];

/** Steps between every two tiles, for how far off the chasers are; 255 for never. */
const DIST = new Uint8Array(N * N).fill(255);
{
  const queue = new Int16Array(N);
  for (let from = 0; from < N; from++) {
    if (!open(from % W, Math.floor(from / W))) continue;
    const row = DIST.subarray(from * N, from * N + N);
    row[from] = 0;
    let head = 0;
    let tail = 0;
    queue[tail++] = from;
    while (head < tail) {
      const tile = queue[head++] ?? 0;
      const col = tile % W;
      const r = Math.floor(tile / W);
      for (let dir = 0; dir < 4; dir++) {
        const c = col + (DX[dir] ?? 0);
        const rr = r + (DY[dir] ?? 0);
        if (!open(c, rr)) continue;
        const to = tileOf(c, rr);
        if ((row[to] ?? 0) !== 255) continue;
        row[to] = Math.min(254, (row[tile] ?? 0) + 1);
        queue[tail++] = to;
      }
    }
  }
}

/** Something moving through the maze: past the centre of tile (c, r) by `d` tiles. */
interface Mover {
  c: number;
  r: number;
  dir: Dir;
  d: number;
}

/** A chaser in the play-through. */
interface Ghost extends Mover {
  index: number;
  kind: ChaserKind | undefined;
  frightened: boolean;
  /** Seconds before it's out of the pen and moving. */
  from: number;
  gone: boolean;
}

/** One play-through in the player's head. */
interface Plan {
  t: number;
  hero: Mover;
  ghosts: Ghost[];
  value: number;
  eaten: number[];
  frightUntil: number;
  switchAt: number;
  scatter: boolean;
  fruit: boolean;
}

/** A mover from a sprite's position; `early` if it can still turn just past the centre. */
function mover(x: number, y: number, dir: Dir, early: boolean): Mover {
  const col = Math.floor(x / TILE);
  const row = Math.floor(y / TILE);
  const ahead =
    DX[dir] !== 0 ? (col * TILE + HALF - x) * DX[dir] : (row * TILE + HALF - y) * DY[dir];
  if (ahead > (early ? -CORNER : 0)) {
    return { c: wrap(col - DX[dir]), r: row - DY[dir], dir, d: 1 - ahead / TILE };
  }
  return { c: wrap(col), r: row, dir, d: -ahead / TILE };
}

const posX = (m: Mover) => m.c + DX[m.dir] * Math.min(m.d, 1);
const posY = (m: Mover) => m.r + DY[m.dir] * Math.min(m.d, 1);
/** The tile a mover is in, as the model counts it. */
const tileIn = (m: Mover) => tileOf(Math.round(posX(m)), Math.round(posY(m)));
const near = (a: Mover, b: Mover, reach: number) => {
  let dx = Math.abs(posX(a) - posX(b));
  if (dx > W / 2) dx = W - dx;
  return dx < reach && Math.abs(posY(a) - posY(b)) < reach;
};
/** Onto the next tile's centre. */
const arrive = (m: Mover) => {
  m.c = wrap(m.c + DX[m.dir]);
  m.r += DY[m.dir];
  m.d -= 1;
};
/** Turned round where it stands. */
const turnRound = (m: Mover) => {
  m.c = wrap(m.c + DX[m.dir]);
  m.r += DY[m.dir];
  m.dir = reverse(m.dir);
  m.d = 1 - m.d;
};

const copy = (p: Plan): Plan => ({
  ...p,
  hero: { ...p.hero },
  ghosts: p.ghosts.map((g) => ({ ...g })),
  eaten: p.eaten.slice(),
});

/** What the player last took in of the chasers. */
interface Seen {
  x: number;
  y: number;
  dir: Dir;
  state: string;
  frightened: boolean;
}

export const bot = defineBot(MazeChaseGame, (game, input, context) => {
  const keys = new Keys(input);
  const stamina = new Stamina(TIRE_AFTER);
  /** Steps from each tile to the nearest pellet. */
  const toPellet = new Uint8Array(N);
  const queue = new Int16Array(N);

  let wait = -1;
  let clock = 0;
  let lastSaid = -QUIET;
  /** What the chasers were doing lately, oldest first; the player sees them late. */
  const history: { at: number; seen: Seen[] }[] = [];
  let lag = 0.12;
  let nextCheck = 0;
  /** Until when the player is misjudging the gap to the chasers. */
  let carelessUntil = -Infinity;
  let updates = 0;
  /** The tile and way the last plan was made coming up to. */
  let planned = -1;
  let turnedAt = -Infinity;
  /** The junction to turn at and the way to go there, or -1 for none. */
  let turnTile = -1;
  let turnWay = -1;
  let closeCall = false;
  let fright = 0;
  let eaten = 0;
  let praised = false;
  let eyes = new Set<number>();
  let lastPhase = game.stage;

  const say = (event: string, details?: Record<string, string | number>) => {
    if (clock - lastSaid < QUIET) return;
    lastSaid = clock;
    context.say(event, details);
  };

  const look = (): Seen[] =>
    game.pack.map((c) => ({
      x: c.x,
      y: c.y,
      dir: c.dir,
      state: c.state,
      frightened: c.frightened,
    }));

  /** The chasers as they were `lag` seconds ago. */
  const remembered = (): Seen[] => {
    for (let i = history.length - 1; i >= 0; i--) {
      const entry = history[i];
      if (entry && clock - entry.at >= lag) return entry.seen;
    }
    return history[0]?.seen ?? look();
  };

  /** Pellets left, and how many of them are regular (not power) pellets. */
  let left = 0;
  let regular = 0;

  /** Counts the pellets left and fills `toPellet` with a walk out from each. */
  const measurePellets = () => {
    const pellets = game.pelletAt;
    left = 0;
    regular = 0;
    toPellet.fill(255);
    let head = 0;
    let tail = 0;
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (!pellets[row * COLS + col]) continue;
        left++;
        if (pellets[row * COLS + col] === 1) regular++;
        toPellet[tileOf(col, row)] = 0;
        queue[tail++] = tileOf(col, row);
      }
    }
    while (head < tail) {
      const tile = queue[head++] ?? 0;
      const col = tile % W;
      const row = Math.floor(tile / W);
      for (let dir = 0; dir < 4; dir++) {
        const c = col + DX[dir as Dir];
        const r = row + DY[dir as Dir];
        if (!open(c, r)) continue;
        const to = tileOf(c, r);
        if ((toPellet[to] ?? 0) !== 255) continue;
        toPellet[to] = Math.min(254, (toPellet[tile] ?? 0) + 1);
        queue[tail++] = to;
      }
    }
  };

  /** Works out which way to go at the coming junction, and whether to turn round now. */
  const decide = (): boolean => {
    const rules = game.rules;
    const hero = game.muncher;
    const careless = clock < carelessUntil;
    const horizon = careless ? CARELESS_LOOK : LOOK;
    const wary = REACH + (careless ? CARELESS_WARY : WARY);
    const pellets = game.pelletAt;
    measurePellets();

    const seen = remembered();
    const start: Plan = {
      t: 0,
      hero: mover(hero.x, hero.y, hero.dir, true),
      ghosts: [],
      value: 0,
      eaten: [],
      frightUntil: game.frightened,
      switchAt: game.frightened + game.modeLeft,
      scatter: game.scatter,
      fruit: game.fruitOut,
    };
    seen.forEach((c, index) => {
      const leaving = c.state === 'leaving';
      if (c.state !== 'active' && !leaving) return;
      const from = leaving
        ? (Math.abs(c.x - DOOR_X) + Math.abs(c.y - DOOR_Y)) / (0.5 * BASE_SPEED * TILE)
        : 0;
      start.ghosts.push({
        ...(leaving ? mover(DOOR_X, DOOR_Y, 2, false) : mover(c.x, c.y, c.dir, false)),
        index,
        kind: game.pack[index]?.kind,
        frightened: c.frightened,
        from,
        gone: false,
      });
    });
    const [hurry1, hurry2] = rules.hurry;

    /** Where a chaser heads for, as the model's rule has it. */
    const goal = (p: Plan, g: Ghost): readonly [number, number] => {
      const hc = Math.round(posX(p.hero));
      const hr = Math.round(posY(p.hero));
      const dir = p.hero.dir;
      const kind = g.kind;
      if (!kind) return [hc, hr];
      const hurrying = g.index === 0 && left <= hurry1;
      if (p.scatter && !hurrying) return kind.corner;
      switch (kind.personality) {
        case 'hunter':
          return [hc, hr];
        case 'ambusher':
          return [hc + DX[dir] * 4, hr + DY[dir] * 4];
        case 'trickster': {
          const px = hc + DX[dir] * 2;
          const py = hr + DY[dir] * 2;
          const leader = p.ghosts.find((other) => other.index === 0);
          if (!leader) return [px, py];
          return [px * 2 - Math.round(posX(leader)), py * 2 - Math.round(posY(leader))];
        }
        case 'wanderer': {
          const dx = g.c - hc;
          const dy = g.r - hr;
          return dx * dx + dy * dy > 64 ? [hc, hr] : kind.corner;
        }
      }
    };

    /** A chaser choosing its way at a tile's centre; frightened, it's taken to come at the Muncher. */
    const steer = (p: Plan, g: Ghost) => {
      const [tx, ty] = g.frightened
        ? [Math.round(posX(p.hero)), Math.round(posY(p.hero))]
        : goal(p, g);
      const back = reverse(g.dir);
      let best = Infinity;
      let way: Dir = back;
      for (const d of PREFERENCE) {
        if (d === back || !open(g.c + DX[d], g.r + DY[d])) continue;
        const dx = g.c + DX[d] - tx;
        const dy = g.r + DY[d] - ty;
        if (dx * dx + dy * dy < best) {
          best = dx * dx + dy * dy;
          way = d;
        }
      }
      g.dir = way;
    };

    const ghostSpeed = (g: Ghost) => {
      if (inTunnel(wrap(Math.round(posX(g))), Math.round(posY(g)))) return rules.tunnel;
      if (g.frightened) return rules.chaserFright;
      if (g.index !== 0) return rules.chaser;
      return rules.chaser + (left <= hurry2 ? 0.1 : left <= hurry1 ? 0.05 : 0);
    };

    /** The Muncher reaching a tile's centre: what it eats there. */
    const reachTile = (p: Plan) => {
      const h = p.hero;
      const tile = tileOf(h.c, h.r);
      const fade = 1 - p.t / (2 * LOOK);
      if (p.fruit && FRUIT_TILES.includes(tile)) {
        p.fruit = false;
        p.value += 30 * fade;
      }
      if (h.c >= COLS || p.eaten.includes(tile)) return;
      const pellet = pellets[h.r * COLS + h.c];
      if (!pellet) return;
      p.eaten.push(tile);
      h.d -= ((pellet === 2 ? 3 : 1) / 60) * rules.hero * BASE_SPEED;
      if (pellet === 1) {
        p.value += 10 * fade;
        return;
      }
      // A power pellet is worth most with a chaser close by, and little otherwise.
      let closest = 255;
      for (const g of p.ghosts) {
        if (g.gone || g.frightened) continue;
        closest = Math.min(closest, DIST[tile * N + tileIn(g)] ?? 255);
      }
      p.value += (closest <= 8 ? 40 : regular <= 20 ? 10 : -15) * fade;
      if (rules.frightTime <= 0) return;
      p.frightUntil = p.t + rules.frightTime;
      p.switchAt = Math.max(p.switchAt, p.t) + rules.frightTime;
      for (const g of p.ghosts) {
        if (g.gone) continue;
        g.frightened = true;
        if (p.t >= g.from) turnRound(g);
      }
    };

    /** The ways on from the tile the Muncher has just reached, not turning back. */
    const waysOn = (h: Mover): Dir[] => {
      const back = reverse(h.dir);
      const ways: Dir[] = [];
      for (const d of [0, 1, 2, 3] as const) {
        if (d !== back && open(h.c + DX[d], h.r + DY[d])) ways.push(d);
      }
      return ways.length > 0 ? ways : [back];
    };

    let rootTile = -1;
    const rootScores: number[] = [];

    /** Plays a plan on to the horizon, taking the best way at each junction; its score. */
    const play = (p: Plan, depth: number): number => {
      for (;;) {
        const h = p.hero;
        if (h.d >= 1) {
          arrive(h);
          reachTile(p);
          const ways = waysOn(h);
          if (ways.length > 1 && depth < DEPTH) {
            let best = -Infinity;
            for (const way of ways) {
              const next = copy(p);
              next.hero.dir = way;
              const score = play(next, depth + 1);
              if (depth === 0) rootScores[way] = score;
              best = Math.max(best, score);
            }
            if (depth === 0) rootTile = tileOf(h.c, h.r);
            return best;
          }
          if (ways.length > 1) {
            // Past what it can think through: on towards the nearest pellet.
            let way = ways[0] ?? h.dir;
            for (const d of ways) {
              const to = toPellet[tileOf(h.c + DX[d], h.r + DY[d])] ?? 255;
              if (to < (toPellet[tileOf(h.c + DX[way], h.r + DY[way])] ?? 255)) way = d;
            }
            h.dir = way;
          } else {
            h.dir = ways[0] ?? h.dir;
          }
          continue;
        }
        if (p.t >= horizon) break;

        p.t += DT;
        const scared = p.t < p.frightUntil;
        if (!scared) for (const g of p.ghosts) g.frightened = false;
        if (p.t >= p.switchAt) {
          p.switchAt = Infinity;
          p.scatter = !p.scatter;
          for (const g of p.ghosts) if (!g.gone && p.t >= g.from) turnRound(g);
        }
        h.d += (scared ? rules.heroFright : rules.hero) * BASE_SPEED * DT;
        for (const g of p.ghosts) {
          if (g.gone || p.t < g.from) continue;
          g.d += ghostSpeed(g) * BASE_SPEED * DT;
          while (g.d >= 1) {
            arrive(g);
            steer(p, g);
          }
          if (g.frightened) {
            if (near(h, g, REACH - 0.1)) {
              g.gone = true;
              p.value += 60 * (1 - p.t / (2 * LOOK));
            }
          } else if (near(h, g, wary)) {
            // Caught: the later the better, if it must be.
            return -1000 + p.t * 100 + p.value;
          }
        }
      }
      // Room to breathe, and a pellet not far off.
      const here = tileIn(p.hero);
      let room = 8;
      for (const g of p.ghosts) {
        if (g.gone || g.frightened) continue;
        room = Math.min(room, DIST[here * N + tileIn(g)] ?? 255);
      }
      return p.value + room * 2 - Math.min(toPellet[here] ?? 255, 30) * 1.5;
    };

    const onward = play(copy(start), 0);
    const back = copy(start);
    turnRound(back.hero);
    const backward = play(back, 1);

    turnTile = rootTile;
    turnWay = -1;
    let best = -Infinity;
    rootScores.forEach((score, way) => {
      if (score > best) {
        best = score;
        turnWay = way;
      }
    });
    // Turning round with nothing much to gain by it is just dithering.
    const urgent = onward < -500 && backward > onward;
    return backward > onward + DITHER && (urgent || clock - turnedAt >= SETTLE);
  };

  /** Remarks on narrow escapes and on eating chasers. */
  const watch = () => {
    const hero = game.muncher;
    const phase = game.stage;
    if (phase !== lastPhase) {
      // Caught while misjudging the gap, or just after.
      if (phase === 'caught' && clock < carelessUntil + 1.5) say('slip');
      if (phase === 'caught') closeCall = false;
      lastPhase = phase;
    }
    if (phase !== 'play') return;

    let gap = Infinity;
    for (const c of game.pack) {
      if (c.state !== 'active' || c.frightened) continue;
      gap = Math.min(gap, Math.hypot(c.x - hero.x, c.y - hero.y));
    }
    if (gap < 20) closeCall = true;
    if (closeCall && gap > 56) {
      closeCall = false;
      say('close-call');
    }

    const frightLeft = game.frightened;
    if (frightLeft > fright) {
      eaten = 0;
      praised = false;
    }
    fright = frightLeft;
    const nowEyes = new Set<number>();
    game.pack.forEach((c, i) => {
      if (c.state !== 'eyes') return;
      nowEyes.add(i);
      if (!eyes.has(i)) eaten++;
    });
    eyes = nowEyes;
    if (!praised && (eaten >= 4 || (eaten >= 3 && frightLeft <= 0))) {
      praised = true;
      say('big-play', {
        what: eaten >= 4 ? 'all four chasers on one power pellet' : 'three chasers in a row',
      });
    }
  };

  return {
    step(dt) {
      keys.step();
      clock += dt;
      history.push({ at: clock, seen: look() });
      while (history.length > 1 && clock - (history[1]?.at ?? clock) > lag) history.shift();
      watch();
      const phase = game.stage;
      if (phase !== 'play') return;
      stamina.update(dt);

      // Every second or so: how sharp the player is just now.
      if (clock >= nextCheck) {
        nextCheck = clock + 1;
        lag = stamina.delay(0.08, 0.16);
        if (clock > carelessUntil + 2 && stamina.slip(SLIP)) {
          carelessUntil = clock + 2 + Math.random() * 2;
        }
      }

      const hero = game.muncher;
      const here = mover(hero.x, hero.y, hero.dir, true);
      const col = here.c + DX[here.dir];
      const row = here.r + DY[here.dir];
      // A fresh look on coming up to each tile, and every so often between.
      const next = tileOf(col, row) * 4 + hero.dir;
      if (next !== planned || ++updates >= REPLAN) {
        planned = next;
        updates = 0;
        if (decide()) {
          turnedAt = clock;
          turnTile = -1;
          keys.tap(ARROWS[reverse(hero.dir)]);
          return;
        }
      }
      // Coming up to the junction: queue the turn there, or round the corner.
      let want: number = hero.dir;
      if (tileOf(col, row) === turnTile && turnWay >= 0) want = turnWay;
      else if (!open(col + DX[hero.dir], row + DY[hero.dir])) {
        want =
          [0, 1, 2, 3].find(
            (d) => d !== reverse(hero.dir) && open(col + DX[d as Dir], row + DY[d as Dir]),
          ) ?? hero.dir;
      }
      if (want !== hero.want) keys.tap(ARROWS[want as Dir]);
    },
    tick(dt) {
      const status = game.status.value;
      if (status !== 'ready' && status !== 'paused') {
        wait = -1;
        return;
      }
      if (wait < 0) wait = status === 'ready' ? 0.6 + Math.random() * 0.6 : 1.5;
      wait -= dt;
      if (wait > 0) return;
      wait = -1;
      if (status === 'ready') game.start();
      else game.resume();
    },
    dispose() {
      keys.releaseAll();
    },
  };
});
