/**
 * A computer player for Space Pinball. It pulls the plunger back by a
 * slightly different amount each time, flips a flipper just before the
 * ball reaches it, and catches slow balls on a raised flipper to shoot
 * them from near the bat's base, where they fly up the middle. It gives
 * the table a nudge now and then when a ball heads for an outlane, never
 * enough to tilt it. Its timing wanders a little, and now and then it
 * misses a ball entirely, more as it tires, so balls drain and games end.
 */
import { Keys, Stamina, defineBot } from '../engine';
import { PinballGame } from './model';
import { GRAVITY, type Flipper } from './physics';
import { LANE_TOP, LANE_WALL, PLUNGER_REST } from './table';

/** Seconds of play for slips to double in likelihood. */
const TIRE_AFTER = 75;
/** Seconds ahead the player flips, so the bat is coming up as the ball arrives. */
const LEAD = 0.035;
/** Chance of fumbling a ball when fresh. */
const FUMBLE = 0.01;
/** Spread of its flipping time when fresh, in seconds. */
const LATE = 0.005;
/** A ball slower than this can be caught on a raised flipper. */
const CATCH_SPEED = 700;
/** How soon a slow ball must reach the raised bat to be caught there. */
const CATCH_LEAD = 0.12;
/** Where along a bat (0 pivot, 1 tip) a cradled ball is shot from. */
const AIM = 0.3;
/** Seconds between remarks. */
const QUIET = 12;

/** A roughly normal random number, mean 0 and spread 1. */
const wobble = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;

/** One flipper's finger: when it next flips, and when it lets go. */
interface Finger {
  /** The key that works this flipper, left or right. */
  key: string;
  /**
   * Watching for the ball, flipping (button down for `time`), holding the
   * bat up to cradle the ball, or letting it roll down to shoot it.
   */
  mode: 'watch' | 'flip' | 'cradle' | 'aim';
  time: number;
  /** Whether the ball is on its way to this flipper. */
  coming: boolean;
  /** Seconds a cradled ball has lain still, and how long to let it. */
  settle: number;
  wait: number;
  /** How far along the bat to shoot a cradled ball from. */
  aim: number;
  /** This approach's timing error, in seconds. */
  late: number;
  /** Whether this approach is going to be fumbled. */
  fumble: boolean;
  /** Where the ball was when it was last flipped, to tell a save. */
  savedAt: { y: number; time: number } | null;
}

export const bot = defineBot(PinballGame, (game, input, context) => {
  const keys = new Keys(input);
  const stamina = new Stamina(TIRE_AFTER);
  const fingers: Finger[] = game.flippers.map((_, i) => ({
    key: i === 0 ? 'KeyZ' : 'Slash',
    mode: 'watch',
    time: 0,
    coming: false,
    settle: 0,
    wait: 0,
    aim: -1,
    late: 0,
    fumble: false,
    savedAt: null,
  }));
  let wait = -1;
  /** Counting down to pulling the plunger, then how long to hold it. */
  let plungeIn = -1;
  let pullFor = 0;
  /** The bot's own idea of how close the table is to tilting. */
  let shaken = 0;
  let nudgeIn = 0;
  let clock = 0;
  let lastSaid = -QUIET;
  /** Score a moment ago, and the rank and extra balls then. */
  let recent: { time: number; score: number }[] = [];
  let rank = game.rank;
  let extraBalls = game.extraBalls;
  let fumbled = -1;

  const say = (event: string, details?: Record<string, string | number>) => {
    if (clock - lastSaid < QUIET) return;
    lastSaid = clock;
    context.say(event, details);
  };

  /**
   * How soon the ball meets a flipper's top face, in seconds, with where
   * along the bat (0 pivot, 1 tip): never when it is moving away, and
   * null when it is far off or below the bat.
   */
  const meeting = (
    flipper: Flipper,
    angle = flipper.angle,
  ): { due: number; along: number } | null => {
    const { ball } = game;
    const { x, y, length, base, tip } = flipper.spec;
    const ex = Math.cos(angle);
    const ey = Math.sin(angle);
    // The face's normal that points up the table.
    const side = ex > 0 ? 1 : -1;
    if ((ball.x - x) * side * ey - (ball.y - y) * side * ex < 0) return null;
    const along = Math.max(0, Math.min(1, ((ball.x - x) * ex + (ball.y - y) * ey) / length));
    const cx = x + ex * length * along;
    const cy = y + ey * length * along;
    const distance = Math.hypot(ball.x - cx, ball.y - cy) || 0.001;
    const gap = distance - ball.r - base - (tip - base) * along;
    if (gap > 90) return null;
    const ux = (cx - ball.x) / distance;
    const uy = (cy - ball.y) / distance;
    // Closing speed, with the pull of the slope over the next moment.
    const closing = ball.vx * ux + (ball.vy + GRAVITY * LEAD) * uy;
    if (gap <= 1.5) return { due: 0, along };
    return { due: closing > 0 ? gap / closing : Infinity, along };
  };

  const flippers = (dt: number) => {
    game.flippers.forEach((flipper, i) => {
      const finger = fingers[i];
      if (!finger) return;
      const { key } = finger;
      const meet = meeting(flipper);
      const flip = () => {
        keys.hold(key);
        finger.mode = 'flip';
        finger.time = 0.16 + Math.random() * 0.12;
        finger.savedAt = { y: game.ball.y, time: clock };
        finger.aim = -1;
      };
      finger.time -= dt;
      switch (finger.mode) {
        case 'flip':
          if (finger.time > 0) return;
          keys.hold(key, false);
          finger.mode = 'watch';
          return;
        case 'cradle':
          // Holding the bat up with the ball rolling into its crook.
          finger.settle = game.ball.speed > 30 ? 0 : finger.settle + dt;
          if (!meet) {
            keys.hold(key, false);
            finger.mode = 'watch';
          } else if (finger.settle >= finger.wait || finger.time <= 0) {
            // Let it roll down the bat, and flip when it's where the shot goes from.
            keys.hold(key, false);
            finger.mode = 'aim';
            finger.aim = AIM + wobble() * 0.04 * Math.sqrt(stamina.tiredness);
            finger.time = 1.5;
          }
          return;
        case 'aim':
          if (!meet) finger.mode = 'watch';
          else if (meet.along >= finger.aim || finger.time <= 0) flip();
          return;
        default:
          break;
      }
      if (!meet || meet.due === Infinity || meet.along < 0.12) {
        finger.coming = false;
        return;
      }
      if (!finger.coming) {
        // Each new approach gets its own timing, and now and then a fumble.
        finger.coming = true;
        finger.late = wobble() * LATE * Math.sqrt(stamina.tiredness);
        finger.fumble = stamina.slip(FUMBLE);
        if (finger.fumble) fumbled = clock;
      }
      if (finger.fumble) return;
      const raised = meeting(flipper, flipper.spec.up);
      if (
        game.ball.speed < CATCH_SPEED &&
        raised &&
        raised.due < CATCH_LEAD &&
        raised.along > 0.15
      ) {
        // Slow enough to catch, and clear of the bat's swing: put it up and cradle the ball.
        keys.hold(key);
        finger.mode = 'cradle';
        finger.time = 3;
        finger.settle = 0;
        finger.wait = stamina.delay(0.3, 0.9);
      } else if (meet.due <= LEAD + finger.late) flip();
    });
  };

  /** Pulls the plunger back for a random time and lets it go. */
  const plunger = (dt: number) => {
    const { ball } = game;
    const waiting =
      ball.x > LANE_WALL &&
      ball.y > LANE_TOP &&
      Math.abs(ball.vy) < 1 &&
      ball.y > PLUNGER_REST - ball.r - 3 &&
      game.plunger === 0;
    if (pullFor > 0) {
      pullFor -= dt;
      if (pullFor <= 0) keys.hold('Space', false);
      return;
    }
    if (!waiting) {
      plungeIn = -1;
      return;
    }
    if (plungeIn < 0) plungeIn = stamina.delay(0.6, 1.3);
    plungeIn -= dt;
    if (plungeIn > 0) return;
    plungeIn = -1;
    pullFor = 0.55 + Math.random() * 0.4;
    keys.hold('Space');
  };

  /** Bumps the table when a ball drops towards an outlane, carefully. */
  const nudge = (dt: number) => {
    const { ball } = game;
    shaken = Math.max(0, shaken - dt * 0.5);
    nudgeIn -= dt;
    const outlane = (ball.x < 40 || ball.x > 360) && ball.y > 560 && ball.y < 640 && ball.vy > 0;
    if (!outlane || nudgeIn > 0 || shaken > 0.9) return;
    nudgeIn = 1.5;
    if (Math.random() > 0.35) return;
    keys.tap('KeyX');
    shaken += 1;
  };

  /** Remarks on saves just above the drain, drains it fumbled, and big scores. */
  const watch = () => {
    const { ball } = game;
    for (const finger of fingers) {
      const saved = finger.savedAt;
      if (!saved || clock - saved.time > 0.4) continue;
      if (saved.y > 690 && ball.vy < -600) {
        say('close-call');
        finger.savedAt = null;
      }
    }
    if (game.phase === 'drain' && fumbled >= 0 && clock - fumbled < 3) {
      say('slip');
      fumbled = -1;
    }

    recent.push({ time: clock, score: game.score.value });
    recent = recent.filter((entry) => clock - entry.time < 1.5);
    const jump = game.score.value - (recent[0]?.score ?? game.score.value);
    if (game.phase === 'play' && jump >= 20000) {
      const what =
        game.rank > rank
          ? `a mission done, now ${game.rankName.value.toLowerCase()}`
          : game.extraBalls > extraBalls
            ? 'an extra ball'
            : `${jump.toLocaleString('en-US')} points in one go`;
      say('big-play', { what });
      recent = [];
    }
    rank = game.rank;
    extraBalls = game.extraBalls;
  };

  return {
    step(dt) {
      keys.step();
      if (game.status.value !== 'playing') return;
      clock += dt;
      stamina.update(dt);
      if (game.phase === 'play' && !game.tilted) {
        flippers(dt);
        plunger(dt);
        nudge(dt);
      } else {
        keys.releaseAll();
        pullFor = 0;
        for (const finger of fingers) finger.mode = 'watch';
      }
      watch();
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
