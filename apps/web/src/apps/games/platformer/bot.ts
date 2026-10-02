/**
 * Saano's Cloud Hopper player. Like someone who knows the game's feel, it
 * tries moves in its head before making one: keep going, wait, back off,
 * or jump now or a moment later, holding the key for longer or shorter and
 * steering in the air. Each is played forward with the game's own movement
 * and critters, and it takes the one that gets furthest without getting
 * hurt, then keeps checking it as it goes. It ambles and dashes by turns,
 * stops to size up a tricky gap, jumps for coins and blocks on the way, and
 * now and then a jump comes out late or short, more often as it tires.
 */
import { Input, Keys, Stamina, defineBot } from '../engine';
import { updateEnemy } from './actors';
import { HERO_H, HERO_W, moveHero, movePlatforms, onSpikes, steer, type HeroEvents } from './hero';
import { PlatformerGame } from './model';
import { VIEW_W } from './themes';
import { LEVELS, type LevelDef } from './levels';
import { T, TILE, World, type Enemy } from './world';

/** Seconds of play before slips are twice as likely. */
const TIRE_AFTER = 70;
/** Chance a jump comes out late or short when fresh. */
const SLIP = 0.03;
/** Chance it stops to size up an obstacle, and of running rather than walking a stretch. */
const PONDER = 0.5;
const DASH = 0.6;
/** Seconds between remarks. */
const QUIET = 20;
/** The model's step, which every plan is counted in. */
const DT = 1 / 120;
/** Steps a move is played forward at most, and stood still after landing. */
const LIMIT = 300;
const SETTLE = 60;
/** Steps a run is looked ahead before it's trusted, and the least it should cover. */
const RUN_LOOK = 72;
const BLOCKED = 30;
/** Steps between rechecks of a jump in progress, and before a run or a wait is rethought. */
const RECHECK = 12;
const WAIT = 24;
/** Seconds without getting further before it starts trying things. */
const STUCK = 6;

const LEFT = 'ArrowLeft';
const RIGHT = 'ArrowRight';
const RUN_KEY = 'ShiftLeft';
const JUMP = 'KeyZ';

/** A move, as keys over time; times are in steps from when it was chosen. */
interface Plan {
  kind: 'run' | 'wait' | 'back' | 'jump' | 'air';
  /** Holding the run key. */
  run: boolean;
  /** Step the jump key goes down on, or -1 for none. */
  press: number;
  /** Steps the jump key stays down: from the press, or from the start without one. */
  hold: number;
  /** Direction until `turn`, then `then`. */
  first: number;
  turn: number;
  then: number;
  /** Steps played before landing ends it. */
  look: number;
}

interface Outcome {
  safe: boolean;
  score: number;
  /** Units gained by where it lands, and coins and blocks collected on the way. */
  progress: number;
  treasure: number;
}

const NEVER = Number.MAX_SAFE_INTEGER;

const STROLL: Plan = {
  kind: 'run',
  run: false,
  press: -1,
  hold: 0,
  first: 1,
  turn: NEVER,
  then: 1,
  look: RUN_LOOK,
};
const DASHING: Plan = { ...STROLL, run: true };
const STAND: Plan = { ...STROLL, kind: 'wait', first: 0, then: 0, look: 36 };

/** Moves to try from the ground, after going on as it is. */
const GROUND: Plan[] = [STAND, { ...STAND, kind: 'back', first: -1, turn: 18 }];
for (const press of [0, 15, 30]) {
  for (const hold of [5, 20, 60]) {
    for (const [first, turn, then] of [
      [1, NEVER, 1],
      [1, press + 20, 0],
    ] as const) {
      GROUND.push({ kind: 'jump', run: true, press, hold, first, turn, then, look: press + 1 });
    }
  }
}

/** Jumps on the spot, for coins and blocks overhead. */
const HOPS = GROUND.filter((option) => option.kind === 'jump' && option.press === 0);

/** Steering in the air: direction until a step, then another. */
const AIR_STEER: (readonly [number, number, number])[] = [
  [1, NEVER, 1],
  [0, NEVER, 0],
  [-1, NEVER, -1],
  [1, 12, 0],
  [0, 12, 1],
  [-1, 20, 1],
  [1, 12, -1],
];

const dirAt = (plan: Plan, i: number) => (i < plan.turn ? plan.first : plan.then);
const jumpAt = (plan: Plan, i: number) =>
  plan.press >= 0 ? i >= plan.press && i < plan.press + plan.hold : i < plan.hold;

/** A level's map, to copy the world from. */
function levelAt(index: number): LevelDef {
  const level = LEVELS[index] ?? LEVELS[0];
  if (!level) throw new Error('Cloud Hopper has no levels');
  return level;
}

/** Tiles worth jumping for. */
const isTreasure = (tile: number) =>
  tile === T.COIN || tile === T.COIN_BLOCK || tile === T.HEART_BLOCK || tile === T.BRICK;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The hero's box against another, shrunk by `inset` (as the model checks). */
function touching(x: number, y: number, box: Box, inset = 0): boolean {
  return (
    x + inset < box.x + box.w &&
    x + HERO_W - inset > box.x &&
    y + inset < box.y + box.h &&
    y + HERO_H - inset > box.y
  );
}

/** Units of air between the hero's box and another. */
function gapTo(x: number, y: number, box: Box): number {
  const dx = Math.max(box.x - (x + HERO_W), x - (box.x + box.w));
  const dy = Math.max(box.y - (y + HERO_H), y - (box.y + box.h));
  return Math.max(dx, dy);
}

export const bot = defineBot(PlatformerGame, (game, input, context) => {
  const keys = new Keys(input);
  const stamina = new Stamina(TIRE_AFTER);
  const head = new Input();
  /** A copy of the level to play moves out in, and the level it copies. */
  let sandbox: World | null = null;
  let copied: World | null = null;
  let wait = 0;
  let clock = 0;
  let lastSaid = -QUIET;

  let plan: Plan | null = null;
  /** Steps since the plan was chosen, the next recheck, and no rechecks before. */
  let tau = 0;
  let nextCheck = 0;
  let trustUntil = 0;
  let jumpDown = false;
  let runDown = false;
  let pressChecked = false;
  let near: Enemy[] = [];
  /** Running or walking this stretch, and until when. */
  let dashing = true;
  let paceUntil = 0;
  /** Sizing up an obstacle until then; -1 once it has moved on. */
  let ponderUntil = -1;

  // Getting stuck.
  let bestX = 0;
  let bestAt = 0;

  // What it watches for remarks.
  let slippedAt = -Infinity;
  let closeAt = -1;
  let hearts = game.hero.hearts;
  let lastPhase = game.phase;
  let scratched = false;
  let stompRun = 0;
  let seenEnemies: Enemy[] = [];
  let seenStates: Enemy['state'][] = [];
  let lastStatus = game.status.value;

  const say = (event: string, details?: Record<string, string | number>) => {
    if (clock - lastSaid < QUIET) return;
    lastSaid = clock;
    context.say(event, details);
  };

  /**
   * Plays a plan forward from step `from` of it, on copies of everything
   * that moves, through landing and a moment standing still after.
   */
  const rollout = (move: Plan, from: number): Outcome => {
    const real = game.hero;
    const hero = { ...real };
    if (!sandbox || copied !== game.world) {
      copied = game.world;
      sandbox = new World(levelAt(game.level.value));
    }
    const world = sandbox;
    world.tiles.set(game.world.tiles);
    game.world.platforms.forEach((p, i) => Object.assign(world.platforms[i] ?? {}, p));
    const on = real.platform ? game.world.platforms.indexOf(real.platform) : -1;
    hero.platform = world.platforms[on] ?? null;
    const enemies = near.map((e) => ({ ...e }));
    head.releaseAll();
    if (runDown) head.keyDown(RUN_KEY);
    if (jumpDown) head.keyDown(JUMP);
    head.endStep();

    const x0 = real.x;
    const cam0 = game.camX;
    const goalX = game.world.goal.col * TILE + 6;
    let airborne = !hero.grounded;
    let stomps = 0;
    let gap = Infinity;
    let landed = -1;
    let landX = 0;
    const found: number[] = [];
    const collect = (col: number, row: number) => {
      const at = row * world.cols + col;
      if (!found.includes(at)) found.push(at);
    };
    const events: HeroEvents = {
      bump: (col, row) => {
        if (isTreasure(world.at(col, row))) collect(col, row);
      },
      spring: () => undefined,
    };

    const finish = (i: number, hurt: 'dead' | 'hurt' | null): Outcome => {
      const treasure = found.length;
      const progress = (landed >= 0 ? landX : hero.x) - x0;
      if (hurt) {
        const score = (hurt === 'dead' ? -20000 : -10000) + i;
        return { safe: false, progress, treasure, score };
      }
      let score = progress + stomps * 40 + treasure * 15;
      if (gap < 2) score -= 30;
      if (move.press >= from) score -= 6;
      if (landed < 0) score -= 150;
      return { safe: true, progress, treasure, score };
    };

    for (let i = 0; i < LIMIT; i++) {
      const k = from + i;
      const settling = landed >= 0;
      hero.prevX = hero.x;
      hero.prevY = hero.y;
      movePlatforms(world, DT);
      const dir = settling ? 0 : dirAt(move, k);
      if (dir < 0) head.keyDown(LEFT);
      else head.keyUp(LEFT);
      if (dir > 0) head.keyDown(RIGHT);
      else head.keyUp(RIGHT);
      if (move.run) head.keyDown(RUN_KEY);
      else head.keyUp(RUN_KEY);
      if (!settling && k === move.press) {
        head.keyUp(JUMP);
        head.keyDown(JUMP);
        airborne = false;
      } else if (!settling && jumpAt(move, k)) head.keyDown(JUMP);
      else head.keyUp(JUMP);
      steer(world, hero, head, DT);
      moveHero(world, hero, DT, events);
      head.endStep();

      const cx = hero.x + HERO_W / 2;
      const feet = hero.y + HERO_H;
      const liquid = world.at(Math.floor(cx / TILE), Math.floor((feet - 5) / TILE)) === T.LIQUID;
      if (liquid || feet > world.height + 8) return finish(i, 'dead');
      if (hero.invulnerable <= 0 && onSpikes(world, hero)) return finish(i, 'hurt');
      if (hero.x + HERO_W >= goalX)
        return { safe: true, progress: 1e4, treasure: 0, score: 1e5 - i };

      const left = cam0 + hero.x - x0;
      for (const e of enemies) updateEnemy(world, e, DT, cx, left, left + VIEW_W);

      // Coins brushed past on the way.
      const col = Math.floor(cx / TILE);
      const row = Math.floor((hero.y + HERO_H / 2) / TILE);
      if (world.at(col, row) === T.COIN) collect(col, row);

      for (const e of enemies) {
        if (e.state !== 'alive') continue;
        if (!touching(hero.x, hero.y, e, 1)) {
          gap = Math.min(gap, gapTo(hero.x, hero.y, e));
          continue;
        }
        if (e.kind !== 'spiky' && hero.vy > 0 && hero.prevY + HERO_H <= e.y + 6) {
          stomps++;
          hero.y = e.y - HERO_H;
          hero.vy = hero.held ? -310 : -210;
          hero.jumping = true;
          e.state = 'knocked';
          airborne = true;
        } else if (hero.invulnerable <= 0) return finish(i, 'hurt');
      }

      if (settling) {
        if (i >= landed + SETTLE) return finish(i, null);
      } else if (!hero.grounded) {
        airborne = true;
      } else if (k >= move.look && (airborne || move.press < 0)) {
        landed = i;
        landX = hero.x;
        // Only jumps need to land somewhere they can stand; a run is soon looked at again.
        if (move.press < 0 && move.kind !== 'air') return finish(i, null);
      }
    }
    return finish(LIMIT, null);
  };

  /** Critters close enough to matter in the next couple of seconds. */
  const gather = () => {
    const x = game.hero.x;
    near = game.enemies.filter(
      (e) => (e.state === 'alive' || e.state === 'asleep') && e.x > x - 160 && e.x < x + 480,
    );
  };

  /** Coins or blocks a jump or two ahead. */
  const treasureAhead = () => {
    const hero = game.hero;
    const col = Math.floor((hero.x + HERO_W / 2) / TILE);
    const row = Math.floor((hero.y + HERO_H - 1) / TILE);
    for (let c = col; c <= col + 4; c++) {
      for (let r = row - 6; r <= row; r++) if (isTreasure(game.world.at(c, r))) return true;
    }
    return false;
  };

  /** The best of some moves by how they play out, with a shake-up when stuck. */
  const best = (options: Plan[], keep?: (outcome: Outcome) => boolean) => {
    const stuck = clock - bestAt > STUCK;
    let choice: Plan | null = null;
    let top = -Infinity;
    for (const option of options) {
      const outcome = rollout(option, 0);
      if (keep && !keep(outcome)) continue;
      // Stuck, it stops being so sure of itself and tries other things.
      const score = outcome.score + (stuck && outcome.safe ? Math.random() * 120 : 0);
      if (score > top) {
        top = score;
        choice = option;
      }
    }
    return choice;
  };

  /** Picks the next move. */
  const choose = (): Plan => {
    gather();
    const hero = game.hero;
    if (!hero.grounded) {
      const rising = jumpDown && hero.vy < 0;
      const options: Plan[] = [];
      for (const hold of rising ? [0, 8, 24, 60] : [0]) {
        for (const [first, turn, then] of AIR_STEER) {
          options.push({ kind: 'air', run: true, press: -1, hold, first, turn, then, look: 0 });
        }
      }
      return best(options) ?? DASHING;
    }

    const pace = dashing ? DASHING : STROLL;
    const ahead = rollout(pace, 0);
    if (ahead.safe && ahead.progress >= BLOCKED) {
      if (!treasureAhead()) return pace;
      // A detour up for coins or a block, if one lands safely.
      return best(HOPS, (outcome) => outcome.safe && outcome.treasure > 0) ?? pace;
    }

    // Something in the way: now and then it stops to size it up first.
    const stuck = clock - bestAt > STUCK;
    if (ponderUntil < 0 && !stuck && Math.random() < PONDER) {
      const pause = stamina.delay(0.25, 0.7);
      ponderUntil = clock + pause;
      if (pause > 0.6 && Math.random() < 0.3) say('thinking');
    }
    if (clock < ponderUntil && rollout(STAND, 0).safe) return STAND;
    return best([pace, ...GROUND]) ?? pace;
  };

  /** Holds the plan's keys for this step. */
  const drive = (move: Plan) => {
    const dir = dirAt(move, tau);
    keys.hold(LEFT, dir < 0);
    keys.hold(RIGHT, dir > 0);
    runDown = move.run;
    keys.hold(RUN_KEY, runDown);
    if (tau === move.press) keys.tap(JUMP);
    jumpDown = jumpAt(move, tau);
    keys.hold(JUMP, jumpDown);
  };

  const letGo = () => {
    keys.releaseAll();
    jumpDown = false;
    runDown = false;
    plan = null;
  };

  /** A late press or a short hold, now and then. */
  const fumble = (move: Plan): Plan => {
    pressChecked = true;
    if (!stamina.slip(SLIP)) return move;
    slippedAt = clock;
    trustUntil = tau + 36;
    if (Math.random() < 0.5) {
      const late = 5 + Math.floor(Math.random() * 8);
      return { ...move, press: move.press + late, look: move.look + late, turn: move.turn + late };
    }
    return { ...move, hold: Math.min(move.hold, 3) };
  };

  /** Notices hurts after slips, near misses, stomp runs and fine finishes. */
  const watch = () => {
    const hero = game.hero;
    const status = game.status.value;
    if (status !== lastStatus) {
      if ((status === 'clear' || status === 'won') && game.tally.value?.flagBonus === 5000) {
        say('big-play', { what: 'the very top of the flag pole' });
      } else if (status === 'clear' && !scratched) {
        say('big-play', { what: 'a whole world without a scratch' });
      }
      if (status === 'playing' && lastStatus === 'clear') scratched = false;
      lastStatus = status;
    }
    if (status !== 'playing') return;

    const hit = hero.hearts < hearts || (game.phase === 'dying' && lastPhase === 'play');
    hearts = hero.hearts;
    lastPhase = game.phase;
    if (hit) {
      scratched = true;
      closeAt = -1;
      if (clock - slippedAt < 2.5) say('slip');
      slippedAt = -Infinity;
    }
    if (game.phase !== 'play') return;

    if (seenEnemies !== game.enemies) {
      seenEnemies = game.enemies;
      seenStates = seenEnemies.map((e) => e.state);
    }
    if (hero.grounded) stompRun = 0;
    seenEnemies.forEach((e, i) => {
      const was = seenStates[i];
      seenStates[i] = e.state;
      if (was !== 'alive' || e.state === 'alive') return;
      if (Math.abs(hero.y + HERO_H - e.y) > 1 || hero.vy >= 0) return;
      if (++stompRun === 3) say('big-play', { what: 'three stomps without touching the ground' });
    });

    for (const e of seenEnemies) {
      if (e.state !== 'alive' || touching(hero.x, hero.y, e)) continue;
      if (gapTo(hero.x, hero.y, e) < 1.5) closeAt = clock;
    }
    if (closeAt > 0 && clock - closeAt > 0.6) {
      closeAt = -1;
      if (Math.random() < 0.6) say('close-call');
    }
  };

  return {
    step(dt) {
      keys.step();
      clock += dt;
      watch();
      if (game.status.value !== 'playing') return;
      const hero = game.hero;
      if (game.phase !== 'play' || hero.lock > 0) {
        if (plan || jumpDown || runDown) letGo();
        return;
      }
      stamina.update(dt);
      if (hero.x > bestX + TILE || hero.x < bestX - 30 * TILE) {
        bestX = hero.x;
        bestAt = clock;
      }
      if (clock >= paceUntil) {
        dashing = Math.random() < DASH;
        paceUntil = clock + 2 + Math.random() * 4;
      }

      if (plan) {
        const jumping = plan.kind === 'jump' || plan.kind === 'air';
        if (!jumping) {
          if (tau >= (plan.kind === 'run' ? RECHECK : WAIT)) plan = null;
        } else if (hero.grounded && tau > plan.press + 1) {
          plan = null;
        } else if (tau >= nextCheck && tau >= trustUntil) {
          gather();
          nextCheck = tau + Math.round(stamina.delay(0.08, 0.12) / DT);
          if (!rollout(plan, tau).safe) plan = null;
        }
      }
      if (!plan) {
        plan = choose();
        tau = 0;
        nextCheck = RECHECK;
        trustUntil = 0;
        pressChecked = false;
        if (plan.kind === 'jump' || plan.kind === 'air') ponderUntil = -1;
      }
      if (tau === plan.press && !pressChecked) plan = fumble(plan);
      drive(plan);
      tau++;
    },

    tick(dt) {
      const status = game.status.value;
      if (status === 'ready' || status === 'paused' || status === 'clear') {
        if (wait <= 0) {
          wait = status === 'ready' ? 0.6 + Math.random() * 0.6 : status === 'paused' ? 1.5 : 3;
        }
        wait -= dt;
        if (wait > 0) return;
        wait = 0;
        if (status === 'ready') game.start();
        else if (status === 'paused') game.resume();
        else game.nextLevel();
        return;
      }
      wait = 0;
    },

    dispose() {
      keys.releaseAll();
    },
  };
});
