/**
 * A computer player for Invaders. It plays on the keys: it holds left or
 * right to line up under the alien it means to shoot (the lowest in a
 * column, leading its march) or the mystery ship, and taps fire at a
 * player's pace. Bombs it has noticed it steps aside from, or lets a
 * shield take. It notices them a moment late, and later still as it
 * tires, now and then misses one altogether or fumbles the keys, so the
 * waves wear it down and its games end.
 */
import { Keys, Stamina, clamp, defineBot, rand } from '../engine';
import { BOMB_H, PLAYER, W } from './art';
import { ALIEN_H, type Alien } from './formation';
import {
  InvadersGame,
  PLAYER_SPEED,
  PLAYER_W,
  PLAYER_Y,
  SAUCER_SPEED,
  SAUCER_W,
  SAUCER_Y,
  SHOT_H,
  SHOT_SPEED,
  type Bomb,
} from './model';

/** Seconds of play for slips to double in likelihood. */
const TIRE_AFTER = 120;
/** Seconds between remarks. */
const QUIET = 12;
/** Where the cannon's left edge can go. */
const MIN_X = 6;
const MAX_X = W - 6 - PLAYER_W;
/** The shot leaves from this far right of the cannon's left edge. */
const MUZZLE = Math.floor(PLAYER_W / 2);
const PLAYER_H = PLAYER.length;
/** How far ahead a dodge is planned, in seconds, and how finely. */
const HORIZON = 2;
const SAMPLE = 1 / 30;
const LEFT = ['ArrowLeft'];
const RIGHT = ['ArrowRight'];

/** What the player made of a bomb when it first saw it. */
interface Sighting {
  /** When it was first on screen, by the bot's clock. */
  at: number;
  /** Seconds before the player reacts to it. */
  react: number;
  /** Never noticed at all. */
  missed: boolean;
  /** Pixels to spare the player means to leave it. */
  margin: number;
  remarked: boolean;
}

/** When a bomb would be level with the cannon, and the cannon edges it would hit between. */
interface Threat {
  from: number;
  to: number;
  /** The cannon's left edge is in danger between these. */
  left: number;
  right: number;
}

export const bot = defineBot(InvadersGame, (game, input, context) => {
  const keys = new Keys(input);
  const stamina = new Stamina(TIRE_AFTER);
  let clock = 0;
  let lastSaid = -QUIET;
  let wait = -1;
  let sightings = new WeakMap<Bomb, Sighting>();
  /** The alien being hunted, and where the aliens were last step. */
  let target: Alien | null = null;
  let lastX = new WeakMap<Alien, number>();
  /** The formation's sideways speed, as the eye judges it. */
  let drift = 0;
  /** Seconds before the next shot may go. */
  let reload = 0;
  let shotWasFlying = false;
  /** A fumble: the wrong key held until then. */
  let fumble: { key: string[]; until: number } | null = null;
  let ship: { x: number } | null = null;
  /** Seconds to the next look, and where the cannon is headed and aimed. */
  let glance = 0;
  let aim = 0;
  let goal = 0;
  let score = game.score.value;

  const say = (event: string, details?: Record<string, string | number>) => {
    if (clock - lastSaid < QUIET) return;
    lastSaid = clock;
    context.say(event, details);
  };

  const hold = (left: boolean, right: boolean) => {
    keys.hold('ArrowLeft', left);
    keys.hold('ArrowRight', right);
  };

  /** Whether a shield takes a bomb before it reaches the cannon. */
  const shielded = (bomb: Readonly<Bomb>) =>
    game.bunkers.some(
      (shield) =>
        shield.near(bomb.x, bomb.y, 3, PLAYER_Y - bomb.y) &&
        shield.scan(bomb.x + 1, bomb.y, PLAYER_Y) !== null,
    );

  /** The bombs the player has seen coming that a shield won't stop. */
  const threats = (): Threat[] => {
    const list: Threat[] = [];
    for (const bomb of game.fallingBombs) {
      let seen = sightings.get(bomb);
      if (!seen) {
        seen = {
          at: clock,
          react: stamina.delay(0.1, 0.2),
          missed: stamina.slip(0.008),
          margin: rand(1, 2.5),
          remarked: false,
        };
        sightings.set(bomb, seen);
      }
      if (seen.missed || clock - seen.at < seen.react || shielded(bomb)) continue;
      const cx = bomb.x + 1;
      list.push({
        from: (PLAYER_Y - bomb.y - BOMB_H) / bomb.speed - 0.05,
        to: (PLAYER_Y + PLAYER_H - bomb.y) / bomb.speed + 0.05,
        left: cx - PLAYER_W - seen.margin,
        right: cx + 1 + seen.margin,
      });
    }
    return list;
  };

  /**
   * The first moment, within the horizon, a cannon heading from `x` to
   * `goal` at full speed would be hit; Infinity if never.
   */
  const firstHit = (x: number, goal: number, list: Threat[]): number => {
    const span = Math.min(
      HORIZON,
      list.reduce((end, threat) => Math.max(end, threat.to), 0),
    );
    for (let t = 0; t <= span; t += SAMPLE) {
      const step = Math.min(Math.abs(goal - x), PLAYER_SPEED * t);
      const at = x + Math.sign(goal - x) * step;
      for (const threat of list) {
        if (t >= threat.from && t <= threat.to && at >= threat.left && at <= threat.right) {
          return t;
        }
      }
    }
    return Infinity;
  };

  /** Where to go: the safe place nearest `aim`, or the one hit latest. */
  const plan = (x: number, aim: number): number => {
    const list = threats();
    if (list.length === 0) return aim;
    const places = [aim, x, MIN_X, MAX_X];
    for (const threat of list) places.push(threat.left - 1, threat.right + 1);
    for (const away of [8, 16, 28, 44]) places.push(x - away, x + away);
    let best = x;
    let cost = Infinity;
    for (const place of places) {
      const goal = clamp(place, MIN_X, MAX_X);
      const hit = firstHit(x, goal, list);
      const c =
        hit === Infinity ? Math.abs(goal - aim) : 1e4 - hit * 100 + Math.abs(goal - x) / 100;
      if (c < cost) {
        cost = c;
        best = goal;
      }
    }
    return best;
  };

  /** Judges how fast the formation is marching sideways. */
  const watchMarch = (dt: number) => {
    let moved = 0;
    let alive = 0;
    for (const alien of game.invaders) {
      if (!alien.alive) continue;
      alive++;
      const before = lastX.get(alien);
      if (before !== undefined) moved += alien.x - before;
      lastX.set(alien, alien.x);
    }
    if (alive === 0 || dt <= 0) return;
    const seen = moved / alive / dt;
    drift += (seen - drift) * Math.min(1, dt / 0.4);
  };

  /** Where the shot should leave from to meet an alien, as a cannon left edge. */
  const lineUp = (alien: Readonly<Alien>): number => {
    const flight = (PLAYER_Y - SHOT_H - alien.y - ALIEN_H / 2) / SHOT_SPEED;
    return alien.x + alien.w / 2 - 0.5 + drift * flight - MUZZLE;
  };

  /** Where to meet the mystery ship from, if it can be reached in time. */
  const meetShip = (x: number): number | null => {
    const saucer = game.mysteryShip;
    if (!saucer || game.invaders.filter((a) => a.alive).length < 4) return null;
    const flight = (PLAYER_Y - SHOT_H - SAUCER_Y - 4) / SHOT_SPEED;
    for (let t = 0.1; t < 4; t += 0.05) {
      const center = saucer.x + saucer.dir * SAUCER_SPEED * (t + flight) + SAUCER_W / 2;
      const goal = center - MUZZLE;
      if (goal < MIN_X || goal > MAX_X) continue;
      if (Math.abs(goal - x) / PLAYER_SPEED + 0.1 <= t) return goal;
    }
    return null;
  };

  /** The alien worth going for: low ones first, near ones, the current one. */
  const chooseTarget = (x: number): Alien | null => {
    const lowest = new Map<number, Alien>();
    for (const alien of game.invaders) {
      if (!alien.alive) continue;
      const other = lowest.get(alien.col);
      if (!other || alien.y > other.y) lowest.set(alien.col, alien);
    }
    let best: Alien | null = null;
    let cost = Infinity;
    for (const alien of lowest.values()) {
      const goal = clamp(lineUp(alien), MIN_X, MAX_X);
      let c = Math.abs(goal - x) / PLAYER_SPEED - alien.y / 60;
      if (alien === target) c -= 0.4;
      if (c < cost) {
        cost = c;
        best = alien;
      }
    }
    return best;
  };

  /** A remark on a bomb that only just missed. */
  const watchNearMisses = (x: number) => {
    const left = Math.round(x);
    for (const bomb of game.fallingBombs) {
      if (bomb.y + BOMB_H <= PLAYER_Y || bomb.y >= PLAYER_Y + PLAYER_H) continue;
      const seen = sightings.get(bomb);
      if (!seen || seen.remarked) continue;
      const cx = bomb.x + 1;
      const gap = cx < left - 1 ? left - 1 - cx : cx - left - PLAYER_W;
      if (gap >= 1 && gap <= 2) {
        seen.remarked = true;
        say('close-call');
      }
    }
  };

  return {
    step(dt) {
      keys.step();
      if (game.status.value !== 'playing') return;
      if (!game.fighting) {
        hold(false, false);
        target = null;
        sightings = new WeakMap();
        lastX = new WeakMap();
        drift = 0;
        ship = null;
        glance = 0;
        return;
      }
      clock += dt;
      stamina.update(dt);
      watchMarch(dt);
      const x = game.cannonX;

      // The mystery ship gone with a jump in the score: shot down.
      const points = game.score.value - score;
      score = game.score.value;
      if (ship && !game.mysteryShip && points >= 50) say('big-play', { what: 'the mystery ship' });
      ship = game.mysteryShip;

      // Where to be, looked at again a few dozen times a second.
      glance -= dt;
      if (glance <= 0) {
        glance += SAMPLE;
        const saucer = meetShip(x);
        target = chooseTarget(x);
        aim = saucer ?? (target ? clamp(lineUp(target), MIN_X, MAX_X) : x);
        // The last few aliens outrun the cannon: wait for one heading away to turn back.
        if (
          !saucer &&
          Math.abs(drift) > PLAYER_SPEED * 0.6 &&
          Math.sign(aim - x) === Math.sign(drift)
        ) {
          aim = x;
        }
        goal = plan(x, aim);
      }
      watchNearMisses(x);

      if (fumble && clock >= fumble.until) fumble = null;
      if (!fumble && goal === aim && stamina.slip(0.0002)) {
        fumble = { key: goal < x ? RIGHT : LEFT, until: clock + rand(0.15, 0.3) };
        say('slip');
      }
      if (fumble) hold(fumble.key === LEFT, fumble.key === RIGHT);
      else hold(goal < x - 0.6, goal > x + 0.6);

      // One shot at a time, fired once lined up, at a player's pace.
      const flying = game.shotFlying;
      if (shotWasFlying && !flying) reload = stamina.delay(0.06, 0.16);
      shotWasFlying = flying;
      reload -= dt;
      if (!flying && reload <= 0 && Math.abs(aim - x) <= 1.2 && Math.abs(goal - aim) <= 1.2) {
        keys.tap('Space');
        reload = 0.1;
      }
    },
    tick(dt) {
      const status = game.status.value;
      if (status !== 'ready' && status !== 'paused') {
        wait = -1;
        return;
      }
      if (wait < 0) wait = status === 'ready' ? rand(0.6, 1.2) : 1.5;
      wait -= dt;
      if (wait > 0) return;
      wait = -1;
      if (status === 'ready') {
        score = 0;
        game.start();
      } else {
        game.resume();
      }
    },
    dispose() {
      keys.releaseAll();
    },
  };
});
