/**
 * A computer player for Snake. After each move it looks for the shortest
 * way to the apple (or the golden apple, while there's time to reach it),
 * and takes it only if the snake could still reach its own tail once it
 * had eaten; otherwise it follows its tail round until the way is safe.
 * It steers with the arrow keys, one tap a move ahead, and as it tires it
 * now and then turns a move late or the wrong way, which in the end runs
 * it into something.
 */
import { Keys, Stamina, defineBot } from '../engine';
import { COLS, ROWS, SnakeGame, type Dir } from './model';

const DX = [1, 0, -1, 0] as const;
const DY = [0, 1, 0, -1] as const;
const KEYS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'] as const;
const DIRS: Dir[] = [0, 1, 2, 3];
const SIZE = COLS * ROWS;

/** Chance of a slip on each move when fresh, and seconds to double it. */
const SLIP = 0.00015;
const TIRE_AFTER = 60;
/** Of the slips, how many are a turn left too late (the rest go the wrong way). */
const LATE = 0.6;
/** Seconds between remarks, so Saano doesn't chatter, and between close calls. */
const QUIET = 10;
const CLOSE_CALLS = 60;
/** Lengths worth a remark. */
const MILESTONES = [50, 100, 150, 200];

/** The cell a step from `cell`, or -1 off the lawn. */
function neighbour(cell: number, dir: Dir, wrap: boolean): number {
  let x = (cell % COLS) + DX[dir];
  let y = Math.floor(cell / COLS) + DY[dir];
  if (wrap) {
    x = (x + COLS) % COLS;
    y = (y + ROWS) % ROWS;
  } else if (x < 0 || y < 0 || x >= COLS || y >= ROWS) {
    return -1;
  }
  return y * COLS + x;
}

/** A snake as cell indices, head first, with the segments it has still to grow. */
interface Body {
  cells: number[];
  grow: number;
}

/**
 * The move from which each cell is clear for the head: 0 for open lawn,
 * and for each segment the move on which the tail has passed it.
 */
function clearAt(body: Body): Int32Array {
  const clear = new Int32Array(SIZE);
  const n = body.cells.length;
  body.cells.forEach((cell, i) => (clear[cell] = n + body.grow - i));
  return clear;
}

interface Reach {
  /** Moves to each cell, or -1 where the head can't get. */
  dist: Int32Array;
  /** The cell each was reached from. */
  from: Int32Array;
  count: number;
}

/**
 * Breadth first from the head, counting moves, so a cell the body is on
 * can be entered once the tail has moved off it.
 */
function reach(body: Body, wrap: boolean): Reach {
  const clear = clearAt(body);
  const dist = new Int32Array(SIZE).fill(-1);
  const from = new Int32Array(SIZE).fill(-1);
  const head = body.cells[0] ?? 0;
  dist[head] = 0;
  const queue = [head];
  for (const cell of queue) {
    const depth = (dist[cell] ?? 0) + 1;
    for (const dir of DIRS) {
      const next = neighbour(cell, dir, wrap);
      if (next < 0 || dist[next] !== -1 || (clear[next] ?? 0) > depth) continue;
      dist[next] = depth;
      from[next] = cell;
      queue.push(next);
    }
  }
  return { dist, from, count: queue.length };
}

/** The cells from the head to `target`, not counting the head. */
function pathTo(found: Reach, target: number): number[] {
  const path: number[] = [];
  for (let cell = target; (found.dist[cell] ?? 0) > 0; cell = found.from[cell] ?? 0) {
    path.push(cell);
  }
  return path.reverse();
}

/** The snake after moving along `path`, growing by `gain` at its end. */
function follow(body: Body, path: number[], gain: number): Body {
  const cells = [...body.cells];
  let grow = body.grow;
  for (const cell of path) {
    cells.unshift(cell);
    if (grow > 0) grow--;
    else cells.pop();
  }
  return { cells, grow: grow + gain };
}

/** Whether the head could still chase its tail, so it can't be shut in. */
function tailInReach(body: Body, wrap: boolean): boolean {
  const tail = body.cells.at(-1);
  return tail !== undefined && (reach(body, wrap).dist[tail] ?? -1) > 0;
}

/** Which way to go from `cell` into `next`. */
function dirTo(cell: number, next: number, wrap: boolean): Dir {
  return DIRS.find((dir) => neighbour(cell, dir, wrap) === next) ?? 0;
}

interface Plan {
  dir: Dir;
  /** Moves that don't hit anything straight away. */
  options: number;
}

/**
 * The next move: the shortest safe way to a target, or else the move
 * that keeps the tail in reach while going the long way round to it.
 */
function plan(
  body: Body,
  heading: Dir,
  wrap: boolean,
  targets: { cell: number; gain: number; within: number }[],
): Plan {
  const head = body.cells[0] ?? 0;
  const found = reach(body, wrap);
  for (const { cell, gain, within } of targets) {
    const dist = found.dist[cell] ?? -1;
    if (dist <= 0 || dist > within) continue;
    const path = pathTo(found, cell);
    const first = path[0];
    if (first === undefined || !tailInReach(follow(body, path, gain), wrap)) continue;
    return { dir: dirTo(head, first, wrap), options: 0 };
  }

  const apple = targets.at(-1)?.cell ?? -1;
  let best: { dir: Dir; safe: boolean; tail: number; room: number } | null = null;
  let options = 0;
  for (const dir of DIRS) {
    if ((dir + 2) % 4 === heading) continue;
    const next = neighbour(head, dir, wrap);
    if (next < 0 || found.dist[next] !== 1) continue;
    options++;
    const after = follow(body, [next], next === apple ? 1 : 0);
    const ahead = reach(after, wrap);
    const tail = ahead.dist[after.cells.at(-1) ?? 0] ?? -1;
    const option = { dir, safe: tail > 0, tail, room: ahead.count };
    // Keep the tail in reach, taking the long way to it to stall; failing
    // that, the most room.
    const better =
      !best ||
      (option.safe && !best.safe) ||
      (option.safe === best.safe &&
        (option.safe ? option.tail > best.tail : option.room > best.room));
    if (better) best = option;
  }
  return { dir: best?.dir ?? heading, options };
}

export const bot = defineBot(SnakeGame, (game, input, context) => {
  const keys = new Keys(input);
  const stamina = new Stamina(TIRE_AFTER);
  let wait = 0;
  let lastHead: unknown = null;
  /** Seconds since the last move, and an estimate of the time per move. */
  let sinceMove = 0;
  let interval = 0.13;
  let clock = 0;
  let quietUntil = 0;
  let lastScore = 0;
  let lastLength = 0;
  let milestone = 0;
  /** Moves since the snake was down to one way out, if it was. */
  let squeezed = -1;
  let nextCloseCall = 0;

  const say = (event: string, details?: Record<string, string | number>) => {
    if (clock < quietUntil) return;
    quietUntil = clock + QUIET;
    context.say(event, details);
  };

  const remark = () => {
    const score = game.score.value;
    // A golden apple is worth at least 50; an apple only 10.
    if (score - lastScore >= 50) say('big-play', { what: 'a golden apple' });
    lastScore = score;
    const length = game.length.value;
    const next = MILESTONES[milestone];
    if (next !== undefined && length >= next) {
      milestone++;
      say('big-play', { what: `a snake ${next} long` });
    }
    // Still going a few moves after being down to one way out.
    if (squeezed >= 0 && ++squeezed >= 8) {
      squeezed = -1;
      if (clock >= nextCloseCall) {
        nextCloseCall = clock + CLOSE_CALLS;
        say('close-call');
      }
    }
  };

  const decide = () => {
    const wrap = game.wraps;
    const body: Body = {
      cells: game.snake.map((cell) => cell.y * COLS + cell.x),
      grow: game.length.value - game.snake.length,
    };
    const apple = game.food.y * COLS + game.food.x;
    const targets = [{ cell: apple, gain: 1, within: SIZE }];
    const golden = game.golden;
    if (golden) {
      // Only if it can be reached before it goes.
      const within = Math.floor((golden.left - 0.15) / interval);
      targets.unshift({ cell: golden.cell.y * COLS + golden.cell.x, gain: 2, within });
    }
    const heading = game.heading;
    const choice = plan(body, heading, wrap, targets);
    if (choice.options === 1 && body.cells.length >= 40 && squeezed < 0) squeezed = 0;

    let dir = choice.dir;
    if (stamina.slip(SLIP)) {
      // A turn left too late carries on straight; a wrong one goes the
      // other way. Either can run into something.
      const wrong = DIRS.filter((d) => d !== dir && (d + 2) % 4 !== heading);
      dir =
        Math.random() < LATE && dir !== heading
          ? heading
          : (wrong[Math.floor(Math.random() * wrong.length)] ?? dir);
      if (dir !== choice.dir) say('slip');
    }
    if (dir !== heading) keys.tap(KEYS[dir]);
  };

  return {
    step(dt) {
      keys.step();
      if (game.status.value !== 'playing') return;
      clock += dt;
      sinceMove += dt;
      stamina.update(dt);
      const head = game.snake[0];
      if (head === lastHead) return;
      // A shorter snake is a new game, played fresh.
      if (game.length.value < lastLength) {
        stamina.played = 0;
        lastScore = 0;
        milestone = 0;
        squeezed = -1;
      } else if (lastHead) {
        interval = interval * 0.7 + Math.min(0.2, sinceMove) * 0.3;
      }
      lastLength = game.length.value;
      lastHead = head;
      sinceMove = 0;
      remark();
      decide();
    },
    tick(dt) {
      const status = game.status.value;
      if (status === 'ready' || status === 'paused') {
        if (wait <= 0) wait = status === 'ready' ? stamina.delay(0.6, 1.2) : 1.5;
        wait -= dt;
        if (wait > 0) return;
        wait = 0;
        if (status === 'ready') game.start();
        else game.resume();
        return;
      }
      wait = 0;
    },
    dispose() {
      keys.releaseAll();
    },
  };
});
