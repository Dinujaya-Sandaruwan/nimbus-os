/**
 * Saano's Space Rocks player. It mostly holds its ground and turns to
 * shoot, leading each target so the shot meets it: saucers first, then
 * whatever is quickest to turn to, sooner if it's heading for the ship.
 * When drifting on would run it into something it looks a second ahead
 * for a way out (turn and thrust, or hyperspace at the last moment). It
 * notices danger with a human delay and its aim wavers more as it tires,
 * so sooner or later something gets through.
 */
import { Keys, Stamina, defineBot } from '../engine';
import { HEIGHT, SHIP_RADIUS, WIDTH, wrapDelta, type Ship } from './geometry';
import { RocksGame, type Field } from './model';

/** The ship's handling, as a player learns it. */
const TURN_RATE = 4.8;
const THRUST = 310;
const DRAG = 0.38;
const SHOT_SPEED = 570;
const SHOT_RANGE = 0.8;
const MAX_SHOTS = 5;

/** Seconds of play before slips are twice as likely. */
const TIRE_AFTER = 50;
/** Fewest seconds between two remarks. */
const QUIET = 10;
/** How far ahead it looks for collisions, in steps of this many seconds. */
const HORIZON = 1.2;
const LOOK_STEP = 0.05;
/** Room it likes to keep around the ship. */
const ROOM = 8;
/** Thrusting this far off a heading still mostly goes that way. */
const ON_COURSE = 0.3;

/** Something moving: a rock, a saucer, a shot. */
interface Thing {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** A target picked out, with where to aim and when the shot gets there. */
interface Aim {
  thing: object;
  angle: number;
  time: number;
  /** Half the angle the target covers, for when to fire. */
  width: number;
}

/** How a course works out: the closest shave, when it first hits, and with what. */
interface Outlook {
  room: number;
  hit: number;
  nearest: object | null;
}

/** The turn from one heading to another, the short way round. */
function angleTo(from: number, to: number): number {
  const turn = (to - from) % (Math.PI * 2);
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn;
}

/** Where to aim to hit `thing` from the ship, if a shot can reach it in time. */
function intercept(ship: Ship, thing: Thing, radius: number): Aim | null {
  const dx = wrapDelta(thing.x - ship.x, WIDTH);
  const dy = wrapDelta(thing.y - ship.y, HEIGHT);
  // Shots carry the ship's speed, so aim in the ship's frame.
  const ux = thing.vx - ship.vx;
  const uy = thing.vy - ship.vy;
  const a = ux * ux + uy * uy - SHOT_SPEED * SHOT_SPEED;
  const b = 2 * (dx * ux + dy * uy);
  const c = dx * dx + dy * dy;
  const time = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  if (!(time > 0) || time > SHOT_RANGE) return null;
  const ax = dx + ux * time;
  const ay = dy + uy * time;
  return {
    thing,
    angle: Math.atan2(ay, ax),
    time,
    width: Math.max(0.03, Math.atan2(radius * 0.75, Math.hypot(ax, ay))),
  };
}

/**
 * Plays the next second forward with the ship turning to `heading` and
 * thrusting once it's on it (or just drifting if null), and the rest
 * flying straight on.
 */
function outlook(ship: Ship, field: Field, heading: number | null): Outlook {
  const things: [Thing, number][] = field.rocks.map((rock) => [rock, rock.outer]);
  for (const shot of field.saucerShots) things.push([shot, 2]);
  if (field.saucer) things.push([field.saucer, field.saucer.radius]);

  const drag = Math.exp(-DRAG * LOOK_STEP);
  let x = ship.x;
  let y = ship.y;
  let vx = ship.vx;
  let vy = ship.vy;
  let angle = ship.angle;
  const result: Outlook = { room: Infinity, hit: Infinity, nearest: null };
  for (let t = 0; t <= HORIZON; t += LOOK_STEP) {
    for (const [thing, radius] of things) {
      const dx = wrapDelta(thing.x + thing.vx * t - x, WIDTH);
      const dy = wrapDelta(thing.y + thing.vy * t - y, HEIGHT);
      const room = Math.hypot(dx, dy) - radius - SHIP_RADIUS;
      if (room < result.room) {
        result.room = room;
        result.nearest = thing;
      }
      if (room < 0 && t < result.hit) result.hit = t;
    }
    if (heading !== null) {
      const turn = angleTo(angle, heading);
      const most = TURN_RATE * LOOK_STEP;
      angle += Math.max(-most, Math.min(most, turn));
      if (Math.abs(angleTo(angle, heading)) < ON_COURSE) {
        vx += Math.cos(angle) * THRUST * LOOK_STEP;
        vy += Math.sin(angle) * THRUST * LOOK_STEP;
      }
    }
    vx *= drag;
    vy *= drag;
    x += vx * LOOK_STEP;
    y += vy * LOOK_STEP;
  }
  return result;
}

/** How good a course is: anything that hits is bad, a later hit less so. */
const safety = (course: Outlook) =>
  course.hit < Infinity ? -100 + course.hit * 50 : Math.min(course.room, 60);

export const bot = defineBot(RocksGame, (game, input, context) => {
  const keys = new Keys(input);
  let stamina = new Stamina(TIRE_AFTER);
  /** Seconds played, and when it next takes in the field and decides. */
  let clock = 0;
  let decideAt = 0;
  let fireAt = 0;
  let target: Aim | null = null;
  /** The way out it's taking, if anything is coming. */
  let escape: number | null = null;
  let danger: object | null = null;
  let jitter = 0;
  /** Targets with a shot already on its way, and when it lands. */
  let pending = new WeakMap<object, number>();
  /** A narrow escape underway, and the last slip, for remarks. */
  let nearMiss = -1;
  let slipped = -Infinity;
  let lastRemark = -Infinity;
  let lives = game.lives.value;
  let saucer = game.field.saucer;
  let score = game.score.value;
  /** Seconds the game has sat on a screen the bot moves on from. */
  let idle = 0;
  let idleFor = 0.6 + Math.random() * 0.6;

  const say = (event: string, details?: Record<string, string>) => {
    if (clock - lastRemark < QUIET) return;
    lastRemark = clock;
    context.say(event, details);
  };

  /** Aim wavers, more as it tires. */
  const waver = () => (Math.random() * 2 - 1) * 0.025 * Math.min(4, stamina.tiredness);

  // A new game starts fresh.
  let status = game.status.value;
  const unsubscribe = game.status.subscribe(() => {
    const next = game.status.value;
    if (next === 'playing' && status !== 'paused') {
      stamina = new Stamina(TIRE_AFTER);
      clock = 0;
      decideAt = 0;
      fireAt = 0;
      target = null;
      escape = null;
      pending = new WeakMap();
      nearMiss = -1;
      slipped = -Infinity;
      lastRemark = -Infinity;
      lives = game.lives.value;
      score = game.score.value;
    }
    status = next;
    idle = 0;
    idleFor = next === 'paused' ? 1.5 : 0.6 + Math.random() * 0.6;
  });

  /** Looks for a way out if drifting on runs into something; says whether to jump. */
  const lookOut = (ship: Ship, field: Field): boolean => {
    escape = null;
    const drift = outlook(ship, field, null);
    danger = drift.room < ROOM * 3 ? drift.nearest : null;
    if (drift.room >= ROOM || ship.shield > 0.6) return false;
    // Sometimes it doesn't see it coming.
    if (stamina.slip(0.03)) {
      slipped = clock;
      return false;
    }
    let best = safety(drift);
    for (let k = 0; k < 6; k++) {
      const heading = ship.angle + (k * Math.PI) / 3;
      const course = safety(outlook(ship, field, heading));
      if (course > best + 2) {
        best = course;
        escape = heading;
      }
    }
    // Only just getting out of the way of something about to hit.
    if (best >= 0 && best < 12 && drift.hit < 0.5) nearMiss = clock;
    // Nothing gets clear in time: jump.
    return best < 0 && drift.hit < 0.25 && ship.shield <= 0;
  };

  /** Picks what to shoot: saucers first, then what's quick to turn to or coming at it. */
  const choose = (ship: Ship, field: Field) => {
    let best: Aim | null = null;
    let bestCost = Infinity;
    const consider = (aim: Aim | null, bonus: number) => {
      if (!aim) return;
      if ((pending.get(aim.thing) ?? 0) > clock) return;
      const cost = Math.abs(angleTo(ship.angle, aim.angle)) / TURN_RATE + aim.time * 0.5 - bonus;
      if (cost < bestCost) {
        best = aim;
        bestCost = cost;
      }
    };
    if (field.saucer) consider(intercept(ship, field.saucer, field.saucer.radius), 0.5);
    for (const rock of field.rocks) {
      const coming = danger === rock ? 0.5 : 0;
      // Keeping on the same target saves turning back and forth.
      const same = target?.thing === rock ? 0.12 : 0;
      consider(intercept(ship, rock, rock.inner), coming + same + rock.size * 0.05);
    }
    if (best !== target) jitter = waver();
    target = best;
  };

  return {
    step(dt) {
      keys.step();
      if (game.status.value !== 'playing') return;
      stamina.update(dt);
      clock += dt;
      const field = game.field;
      const ship = field.ship;

      // Remarks: the small saucer shot down, a narrow escape, a slip that cost a ship.
      const gained = game.score.value - score;
      score = game.score.value;
      if (saucer?.small && !field.saucer && ship.alive && gained >= 1000) {
        say('big-play', { what: 'shot down the small saucer' });
      }
      saucer = field.saucer;
      if (game.lives.value < lives && clock - slipped < 2) say('slip');
      lives = game.lives.value;

      if (!ship.alive || ship.hyper > 0) {
        keys.hold('ArrowLeft', false);
        keys.hold('ArrowRight', false);
        keys.hold('ArrowUp', false);
        target = null;
        escape = null;
        if (!ship.alive) nearMiss = -1;
        return;
      }
      if (nearMiss >= 0 && clock - nearMiss > 1) {
        nearMiss = -1;
        say('close-call');
      }

      // Taking in the field and deciding takes a moment.
      if (clock >= decideAt) {
        decideAt = clock + stamina.delay(0.1, 0.2);
        if (lookOut(ship, field)) {
          keys.tap('ShiftLeft');
          return;
        }
        choose(ship, field);
      }

      const heading = escape ?? (target ? target.angle + jitter : null);
      const turn = heading === null ? 0 : angleTo(ship.angle, heading);
      const close = TURN_RATE * dt;
      keys.hold('ArrowLeft', turn < -close);
      keys.hold('ArrowRight', turn > close);
      keys.hold('ArrowUp', escape !== null && Math.abs(turn) < ON_COURSE);

      // Fire at a human cadence when the target is lined up.
      if (
        target &&
        escape === null &&
        clock >= fireAt &&
        field.shots.length < MAX_SHOTS &&
        Math.abs(angleTo(ship.angle, target.angle)) < target.width + Math.abs(jitter)
      ) {
        keys.tap('Space');
        pending.set(target.thing, clock + target.time + 0.1);
        fireAt = clock + stamina.delay(0.12, 0.2);
        // Each shot is aimed afresh.
        jitter = waver();
        target = null;
        decideAt = Math.min(decideAt, clock + 0.05);
      }
    },

    tick(dt) {
      const now = game.status.value;
      if (now !== 'ready' && now !== 'paused') return;
      idle += dt;
      if (idle < idleFor) return;
      idle = 0;
      if (now === 'ready') game.start();
      else game.resume();
    },

    dispose() {
      unsubscribe();
      keys.releaseAll();
    },
  };
});
