/**
 * A computer player for Brick Breaker. It plays with the mouse: it works
 * out where the next ball will come down, bouncing off the side walls,
 * and slides the pointer there at a hand's speed, meeting the ball a
 * little off centre to send it at bricks still standing. It launches,
 * fires lasers and catches capsules when there's time. It misjudges the
 * odd ball, more often as it tires, so games end.
 */
import { Keys, Stamina, clamp, defineBot } from '../engine';
import { BALL_R, CAPSULE_H } from './art';
import { BRICK_W, WALL, WIDTH } from './levels';
import { BrickBreakerGame, PADDLE_Y, type Ball } from './model';

/** Seconds of play for slips to double in likelihood. */
const TIRE_AFTER = 70;
/** How fast a hand moves the mouse, units per second. */
const HAND_SPEED = 1500;
/** The steepest bounce off the paddle's ends (as the model's). */
const MAX_ANGLE = 1.05;
const CAPSULE_SPEED = 135;
/** The ball's centre stays between these, bouncing off the side walls. */
const LEFT = WALL + BALL_R;
const RIGHT = WIDTH - WALL - BALL_R;
/** Seconds between remarks. */
const QUIET = 12;

/** Where something moving from `x` at `vx` is after `t` seconds, off the walls. */
function landing(x: number, vx: number, t: number): number {
  const span = RIGHT - LEFT;
  let u = (x + vx * t - LEFT) % (2 * span);
  if (u < 0) u += 2 * span;
  return LEFT + (u > span ? 2 * span - u : u);
}

/** Seconds until a falling ball reaches the paddle. */
const timeToPaddle = (ball: Readonly<Ball>) => (PADDLE_Y - BALL_R - ball.y) / ball.vy;

/** A roughly normal random number, mean 0 and spread 1. */
const wobble = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;

/** One ball on its way down, and how the player means to meet it. */
interface Approach {
  ball: Readonly<Ball>;
  /** Seconds before the player starts to move for it. */
  react: number;
  /** How far off the player's judgement is. */
  error: number;
  /** Where on the paddle to meet it, -1 to 1 (left to right end). */
  aim: number;
  slipped: boolean;
  /** Had to lunge for it at the last moment. */
  late: boolean;
}

export const bot = defineBot(BrickBreakerGame, (game, input, context) => {
  const keys = new Keys(input);
  const stamina = new Stamina(TIRE_AFTER);
  let hand = WIDTH / 2;
  let target = WIDTH / 2;
  let wait = -1;
  let launchIn = -1;
  let fireIn = 0;
  let approach: Approach | null = null;
  let clock = 0;
  let lastSaid = -QUIET;
  let level = game.level.value;
  let standing = game.bricksStanding.length;
  /** When recent bricks broke, for a remark on a big chain. */
  let broken: number[] = [];

  const say = (event: string, details?: Record<string, string | number>) => {
    if (clock - lastSaid < QUIET) return;
    lastSaid = clock;
    context.say(event, details);
  };

  /** Where to meet a ball so it flies off towards a brick worth hitting. */
  const chooseAim = (x: number): number => {
    const bricks = game.bricksStanding.filter((brick) => brick.kind !== 'metal');
    // Bricks with nothing beneath them can be hit straight on.
    const open = bricks.filter(
      (brick) => !bricks.some((other) => other.col === brick.col && other.row > brick.row),
    );
    // Those it can send the ball straight at, if any.
    const aims = open
      .map((brick) => Math.atan2(brick.x + BRICK_W / 2 - x, PADDLE_Y - brick.y) / MAX_ANGLE)
      .sort((a, b) => Math.abs(a) - Math.abs(b));
    const direct = aims.filter((aim) => Math.abs(aim) <= 0.6);
    const choice = direct.length > 0 ? direct : aims.slice(0, 1);
    const aim = choice[Math.floor(Math.random() * choice.length)];
    if (aim === undefined) return wobble() * 0.2;
    return clamp(aim + wobble() * 0.05, -0.6, 0.6);
  };

  const startApproach = (ball: Readonly<Ball>) => {
    const tired = Math.sqrt(stamina.tiredness);
    const slipped = stamina.slip(0.01);
    const side = Math.random() < 0.5 ? -1 : 1;
    approach = {
      ball,
      react: stamina.delay(0.05, 0.13),
      error: slipped
        ? side * (game.paddle.width / 2 + 12 + Math.random() * 30)
        : wobble() * 3 * tired,
      aim: chooseAim(landing(ball.x, ball.vx, timeToPaddle(ball))),
      slipped,
      late: false,
    };
  };

  /** The falling ball that arrives first, if any. */
  const nextBall = (balls: readonly Readonly<Ball>[]) => {
    let best: Readonly<Ball> | null = null;
    for (const ball of balls) {
      if (ball.stuck || ball.vy <= 0 || ball.y > PADDLE_Y) continue;
      if (!best || timeToPaddle(ball) < timeToPaddle(best)) best = ball;
    }
    return best;
  };

  /** A capsule the paddle can collect without leaving a ball to fall. */
  const capsuleWorthIt = (due: number, meet: number): number | null => {
    for (const capsule of game.fallingCapsules) {
      const arrives = (PADDLE_Y - CAPSULE_H / 2 - capsule.y) / CAPSULE_SPEED;
      if (arrives < 0) continue;
      const reach = Math.abs(capsule.x - hand) / HAND_SPEED + 0.08;
      const back = Math.abs(meet - capsule.x) / HAND_SPEED + 0.15;
      if (reach < arrives && arrives + back < due) return capsule.x;
    }
    return null;
  };

  /** Watches the bricks fall, for a remark when a lot go at once. */
  const countBricks = () => {
    const now = game.bricksStanding.length;
    if (game.level.value !== level) {
      level = game.level.value;
      broken = [];
    } else if (now < standing) {
      for (let i = now; i < standing; i++) broken.push(clock);
    }
    standing = now;
    broken = broken.filter((time) => clock - time < 1.2);
    if (broken.length >= 7) {
      say('big-play', { what: `${broken.length} bricks in one go` });
      broken = [];
    }
  };

  const play = (dt: number) => {
    const balls = game.ballsInPlay;
    const paddle = game.paddle;
    countBricks();

    // A ball waiting on the paddle: launch it after a moment.
    if (balls.some((ball) => ball.stuck)) {
      if (launchIn < 0) launchIn = stamina.delay(0.4, 1);
      launchIn -= dt;
      if (launchIn <= 0) {
        keys.tap('Space');
        launchIn = -1;
      }
    } else {
      launchIn = -1;
      if (game.powerTimers.laser > 0) {
        fireIn -= dt;
        if (fireIn <= 0) {
          keys.tap('Space');
          fireIn = 0.3 + Math.random() * 0.2;
        }
      }
    }

    // The ball the player was meeting has bounced back up, or gone.
    if (approach && !(approach.ball.vy > 0 && balls.includes(approach.ball))) {
      const { ball, slipped, late } = approach;
      if (!balls.includes(ball)) {
        if (slipped) say('slip');
      } else if (late && ball.y > PADDLE_Y - 40) say('close-call');
      approach = null;
    }
    const ball = nextBall(balls);
    if (ball && ball !== approach?.ball) startApproach(ball);

    if (approach) {
      const { ball: coming } = approach;
      approach.react -= dt;
      const due = timeToPaddle(coming);
      const meet = landing(coming.x, coming.vx, due) + approach.error;
      const reach = paddle.width / 2 + BALL_R * 0.6;
      if (due < 0.12 && Math.abs(meet - paddle.x) > paddle.width / 2 + 4) approach.late = true;
      if (approach.react <= 0) {
        target = capsuleWorthIt(due, meet) ?? meet - approach.aim * reach;
      }
    } else {
      // Nothing coming down yet: drift under the balls, or fetch a capsule.
      const lowest = balls.reduce<Readonly<Ball> | null>(
        (low, b) => (!b.stuck && (!low || b.y > low.y) ? b : low),
        null,
      );
      const under = lowest ? lowest.x * 0.7 + (WIDTH / 2) * 0.3 : target;
      target = capsuleWorthIt(lowest ? 1.2 : Infinity, under) ?? under;
    }

    const gap = target - hand;
    const most = Math.min(HAND_SPEED, Math.abs(gap) * 14) * dt;
    hand += clamp(gap, -most, most);
    input.pointerMove(hand, PADDLE_Y);
  };

  return {
    step(dt) {
      keys.step();
      if (game.status.value !== 'playing') return;
      clock += dt;
      stamina.update(dt);
      play(dt);
    },

    tick(dt) {
      const status = game.status.value;
      if (status !== 'ready' && status !== 'paused' && status !== 'cleared') {
        wait = -1;
        return;
      }
      if (wait < 0) {
        wait =
          status === 'ready'
            ? 0.6 + Math.random() * 0.6
            : status === 'paused'
              ? 1.5
              : stamina.delay(1, 2);
      }
      wait -= dt;
      if (wait > 0) return;
      wait = -1;
      if (status === 'ready') game.start();
      else if (status === 'paused') game.resume();
      else game.nextLevel();
    },

    dispose() {
      keys.releaseAll();
      input.pointerMove(hand, PADDLE_Y, false);
    },
  };
});
