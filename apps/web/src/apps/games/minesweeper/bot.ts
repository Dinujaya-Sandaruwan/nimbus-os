/**
 * A computer player for Minesweeper. It reads the numbers like a person,
 * opening the cells they prove safe nearest the pointer first, flagging
 * some of the mines it finds and clicking a number whose mines are all
 * flagged to open round it. When nothing is certain it stops to think,
 * then takes the cell least likely to hide a mine. It moves the mouse
 * over the board and clicks at a human pace, and now and then, more as
 * it tires, the click lands on the cell next door.
 */
import { Stamina, defineBot } from '../engine';
import { HIDDEN, OPEN, type Board } from './board';
import { MinesweeperGame } from './model';
import { deduce, risks } from './solver';
import { CELL } from './sprites';

/** Chance a click lands next door when fresh, and seconds to double it. */
const MISCLICK = 0.006;
const TIRE_AFTER = 120;
/** Seconds between remarks, so Saano doesn't chatter. */
const QUIET = 6;
/** A guess this risky that comes off is a narrow escape. */
const RISKY = 0.3;
/** Cells one opening has to uncover to be worth a remark. */
const BIG_OPENING = 12;

interface Action {
  cell: number;
  /** 0 to open (or chord a number), 2 to flag. */
  button: 0 | 2;
  /** Seconds to get there and click. */
  delay: number;
  /** The chance of a mine, for a guess. */
  risk?: number;
}

export const bot = defineBot(MinesweeperGame, (game, input, context) => {
  const stamina = new Stamina(TIRE_AFTER);
  /** The board being played, to notice a new game. */
  let board: Board | null = null;
  /** Whether to flag each mine found, decided once per mine. */
  let flagging = new Map<number, boolean>();
  /** How keen on flags this game: some games a person flags everything. */
  let keenness = 0.5;
  let action: Action | null = null;
  let from = { x: game.width / 2, y: game.height / 2 };
  let target = from;
  let elapsed = 0;
  /** The pointer is down on `target`, to come up next tick. */
  let down = false;
  let opened = 0;
  let wait = 0;
  let clock = 0;
  let quietUntil = 0;

  const say = (event: string, details?: Record<string, string | number>) => {
    if (clock < quietUntil) return;
    quietUntil = clock + QUIET;
    context.say(event, details);
  };

  /** Somewhere on a cell, not always dead centre. */
  const spot = (cell: number) => {
    const { x, y } = game.centre(cell);
    const jitter = () => (Math.random() - 0.5) * CELL * 0.4;
    return { x: x + jitter(), y: y + jitter() };
  };

  /** Cells between the pointer and a cell. */
  const distance = (cell: number) => {
    const { x, y } = game.centre(cell);
    return Math.hypot(x - target.x, y - target.y) / CELL;
  };

  const nearest = (cells: Iterable<number>) => {
    let best = -1;
    let bestDistance = Infinity;
    for (const cell of cells) {
      const d = distance(cell);
      if (d < bestDistance) {
        best = cell;
        bestDistance = d;
      }
    }
    return { cell: best, distance: bestDistance };
  };

  /** The next move: a sure one nearby if there is one, else the safest guess. */
  const choose = (): Action => {
    const field = game.board;
    if (!field.planted) {
      // First click somewhere near the middle.
      const x = Math.floor(field.cols * (0.3 + Math.random() * 0.4));
      const y = Math.floor(field.rows * (0.3 + Math.random() * 0.4));
      return { cell: y * field.cols + x, button: 0, delay: stamina.delay(0.6, 1.2) };
    }
    const known = deduce(field);
    const quick = () => stamina.delay(0.25, 0.7);

    // A number with all its mines flagged opens everything round it.
    const chords: number[] = [];
    for (let i = 0; i < field.size; i++) {
      if (field.state[i] !== OPEN || !field.canChord(i)) continue;
      if (field.chordTargets(i).covered.length >= 2) chords.push(i);
    }
    const flags = [...known.mines].filter((cell) => {
      if (field.state[cell] !== HIDDEN) return false;
      if (!flagging.has(cell)) flagging.set(cell, Math.random() < keenness);
      return flagging.get(cell);
    });
    const safe = [...known.safe].filter((cell) => field.canOpen(cell));

    const options = [
      { ...nearest(chords), button: 0 as const, bias: -1 },
      { ...nearest(safe), button: 0 as const, bias: 0 },
      { ...nearest(flags), button: 2 as const, bias: 0.5 },
    ].filter((o) => o.cell >= 0);
    options.sort((a, b) => a.distance + a.bias - (b.distance + b.bias));
    const sure = options[0];
    if (sure) return { cell: sure.cell, button: sure.button, delay: quick() };

    // Nothing certain from the simple rules: weigh up every cell.
    const chances = risks(field, known);
    let lowest = Infinity;
    for (const chance of chances.values()) lowest = Math.min(lowest, chance);
    const best = [...chances].filter(([, chance]) => chance <= lowest + 1e-9).map(([c]) => c);
    // Among equals, a corner opens most often, then the nearest.
    const corner = (cell: number) => 8 - field.neighbours(cell).length;
    best.sort((a, b) => corner(b) - corner(a) || distance(a) - distance(b));
    const cell = best[0];
    if (cell === undefined) return { cell: anyCovered(field), button: 0, delay: quick() };
    if (lowest <= 1e-9) {
      say('thinking');
      return { cell, button: 0, delay: stamina.delay(1.2, 2.4) };
    }
    say('guess');
    return { cell, button: 0, delay: stamina.delay(1.5, 3), risk: lowest };
  };

  const begin = () => {
    action = choose();
    from = { ...target };
    target = spot(action.cell);
    elapsed = 0;
  };

  /** Mouse up: see how the click went. */
  const release = () => {
    input.pointerUp(target.x, target.y);
    down = false;
    const done = action;
    action = null;
    if (!done || game.status.value === 'lost') return;
    const uncovered = game.board.opened - opened;
    if (done.risk !== undefined && done.risk >= RISKY) say('close-call');
    else if (done.risk === undefined && uncovered >= BIG_OPENING && opened > 0) {
      say('big-play', { what: `${uncovered} cells opened at once` });
    }
  };

  const click = (move: Action) => {
    let cell = move.cell;
    // A slip of the hand lands on the cell next door.
    if (move.button === 0 && game.board.planted && stamina.slip(MISCLICK)) {
      const next = game.board.neighbours(cell);
      const slipped = next[Math.floor(Math.random() * next.length)];
      if (slipped !== undefined && slipped !== cell) {
        cell = slipped;
        target = spot(cell);
        const known = deduce(game.board);
        if (game.board.canOpen(cell) && !known.safe.has(cell)) {
          say('slip');
          // Whatever it opens is luck, not a guess worth remarking on.
          move.risk = undefined;
        }
      }
    }
    opened = game.board.opened;
    input.pointerMove(target.x, target.y);
    input.pointerDown(target.x, target.y, move.button);
    down = true;
  };

  const newBoard = () => {
    board = game.board;
    flagging = new Map();
    keenness = 0.25 + Math.random() * 0.7;
    action = null;
    stamina.played = 0;
  };

  return {
    tick(dt) {
      clock += dt;
      const status = game.status.value;
      if (status === 'paused') {
        wait += dt;
        if (wait >= 1.5) game.resume();
        return;
      }
      wait = 0;
      // Let go a tick after pressing, as a click takes a moment.
      if (down) {
        release();
        return;
      }
      if (status !== 'ready' && status !== 'playing') return;
      if (game.board !== board) newBoard();
      if (status === 'playing') stamina.update(dt);
      if (!action) begin();
      if (!action) return;

      // Glide the pointer over and click when it gets there.
      elapsed += dt;
      const t = Math.min(1, elapsed / Math.max(0.05, action.delay * 0.7));
      const ease = t * t * (3 - 2 * t);
      input.pointerMove(from.x + (target.x - from.x) * ease, from.y + (target.y - from.y) * ease);
      if (elapsed >= action.delay) click(action);
    },
    dispose() {
      if (down) input.pointerUp(target.x, target.y);
      down = false;
      input.releaseAll();
    },
  };
});

/** Any cell that can still be opened, should the sums come to nothing. */
function anyCovered(board: Board): number {
  for (let i = 0; i < board.size; i++) if (board.canOpen(i)) return i;
  return 0;
}
