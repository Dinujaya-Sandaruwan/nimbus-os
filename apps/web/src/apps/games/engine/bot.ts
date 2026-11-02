/**
 * Computer players. A bot reads a game's state and works its Input the
 * way a person would: keys held and tapped, clicks at a human pace, with
 * the occasional slip that grows more likely as it tires, so it plays
 * well but not perfectly and its games come to an end.
 */
import type { CanvasGame } from './GameCanvas';
import type { Input } from './input';
import type { Pilot } from './pilot';

/** What a bot can tell whoever runs it. */
export interface BotContext {
  /**
   * Something worth remarking on, as an event name ("tetris", "close-call")
   * with details for the remark (e.g. `{ lines: 4 }`).
   */
  say(event: string, details?: Record<string, string | number>): void;
  /** The bot is giving up the game, e.g. a patience deal it can't win. */
  resign(): void;
}

export interface Bot {
  /** Before each fixed update while the game runs: hold and tap keys. */
  step?(dt: number): void;
  /**
   * About twenty times a second, running or not: start the game, click
   * through turn-based games, move on to the next level.
   */
  tick?(dt: number): void;
  dispose?(): void;
}

export type BotFactory = (game: CanvasGame, input: Input, context: BotContext) => Bot;

/** A bot for one kind of game; it refuses any other. */
export function defineBot<G extends CanvasGame>(
  kind: abstract new (...args: never[]) => G,
  create: (game: G, input: Input, context: BotContext) => Bot,
): BotFactory {
  return (game, input, context) => {
    if (!(game instanceof kind)) throw new Error(`This bot plays ${kind.name}`);
    return create(game, input, context);
  };
}

/** Seconds between bot ticks. */
const TICK = 0.05;

/**
 * A pilot that plays with a bot, made afresh for each game the window
 * attaches. `onAttach` hears about each game, e.g. to watch its score.
 */
export function botPilot(
  factory: BotFactory,
  context: BotContext,
  onAttach?: (game: CanvasGame) => void,
): Pilot {
  let bot: Bot | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let last = 0;

  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    bot?.dispose?.();
    bot = null;
  };

  return {
    attach(game, input) {
      stop();
      bot = factory(game, input, context);
      onAttach?.(game);
      last = performance.now();
      timer = setInterval(() => {
        const now = performance.now();
        // A throttled background tab shouldn't make one huge tick.
        const dt = Math.min(0.5, (now - last) / 1000);
        last = now;
        bot?.tick?.(dt);
      }, TICK * 1000);
    },
    step(dt) {
      bot?.step?.(dt);
    },
    detach: stop,
  };
}

/**
 * Presses keys on an Input like fingers on a keyboard. A tapped key goes
 * down for one update; call `step()` first in each of the bot's steps.
 */
export class Keys {
  private readonly held = new Set<string>();
  private readonly taps = new Set<string>();

  constructor(private readonly input: Input) {}

  /** Holds a key down, or lets it go. */
  hold(code: string, down = true): void {
    if (down === this.held.has(code)) return;
    if (down) {
      this.held.add(code);
      this.input.keyDown(code);
    } else {
      this.held.delete(code);
      if (!this.taps.has(code)) this.input.keyUp(code);
    }
  }

  /** Presses a key for the next update. */
  tap(code: string): void {
    if (this.taps.has(code)) return;
    // A key already down has to come up to count as a new press.
    this.input.keyUp(code);
    this.input.keyDown(code);
    this.taps.add(code);
  }

  /** Lets go of last step's taps. */
  step(): void {
    for (const code of this.taps) if (!this.held.has(code)) this.input.keyUp(code);
    this.taps.clear();
  }

  releaseAll(): void {
    for (const code of [...this.held, ...this.taps]) this.input.keyUp(code);
    this.held.clear();
    this.taps.clear();
  }
}

/**
 * A player's concentration: sharp at first, then slips get more likely
 * the longer they play, doubling every `tireAfter` seconds of play.
 */
export class Stamina {
  played = 0;

  constructor(
    private readonly tireAfter: number,
    private readonly random: () => number = Math.random,
  ) {}

  /** Counts time actually spent playing. */
  update(dt: number): void {
    this.played += dt;
  }

  /** 1 when fresh, growing with time played. */
  get tiredness(): number {
    return 2 ** (this.played / this.tireAfter);
  }

  /** Whether a slip with this base chance happens now. */
  slip(chance: number): boolean {
    return this.random() < Math.min(1, chance * this.tiredness);
  }

  /** A human pause in seconds, between `min` and `max`, longer when tired. */
  delay(min: number, max: number): number {
    return (min + this.random() * (max - min)) * Math.min(2, Math.sqrt(this.tiredness));
  }
}
