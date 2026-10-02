/**
 * Saano's Block Drop player. For each new piece it weighs every spot the
 * piece can reach, the way the El-Tetris player does (how high it lands,
 * the rows it clears, how ragged the rows and columns get, holes and
 * wells), then taps its way there and hard drops. The pieces fall faster
 * every level while its fingers don't, and it slips more as it tires, so
 * in the end the stack creeps up and tops out.
 */
import { Keys, Stamina, defineBot } from '../engine';
import { COLS, HIDDEN, ROWS, type Board } from './board';
import { BlockDropGame, type Piece } from './model';
import { cellsOf, kicksFor, type Rotation } from './pieces';

/** El-Tetris's weights for the features of the well after a drop. */
const LANDING = -4.500158825082766;
const ERODED = 3.4181268101392694;
const ROW_TRANSITIONS = -3.2178882868487753;
const COLUMN_TRANSITIONS = -9.348695305445199;
const HOLES = -7.899265427351652;
const WELLS = -3.3855972247263626;

/**
 * While the stack is low it keeps the right-hand column clear, for
 * dropping a long piece down it and clearing four rows at once.
 */
const WELL = COLS - 1;
const STACK_UNTIL = 9;
const TETRIS = 60;
const WELL_FILL = 12;

/** Seconds of play before slips are twice as likely. */
const TIRE_AFTER = 90;
/** Fewest seconds between two remarks. */
const QUIET = 10;
/** Rows of stack that feel dangerous, and safe again. */
const HIGH = 15;
const SAFE = 8;

/** A resting spot for the piece: its turn and column, and how good it is. */
export interface Placement {
  rotation: Rotation;
  x: number;
  y: number;
  score: number;
}

/** The piece turned a quarter, kicked like the game kicks it, or null if it can't turn. */
function turn(board: Board, piece: Piece, dir: 1 | -1): Piece | null {
  if (piece.kind === 'O') return piece;
  const to = ((piece.rotation + dir + 4) % 4) as Rotation;
  for (const kick of kicksFor(piece.kind, piece.rotation, to)) {
    const x = piece.x + kick.x;
    const y = piece.y + kick.y;
    if (board.fits(piece.kind, to, x, y)) return { ...piece, rotation: to, x, y };
  }
  return null;
}

function landing(board: Board, piece: Piece): number {
  let y = piece.y;
  while (board.fits(piece.kind, piece.rotation, piece.x, y + 1)) y++;
  return y;
}

/**
 * Every spot the piece can reach from where it is now (turned, then slid
 * sideways, then dropped), best first. While `stacking`, the right-hand
 * column is kept open for a four-line clear.
 */
export function placements(board: Board, piece: Piece, stacking = false): Placement[] {
  const found = new Map<string, Placement>();
  const turns: (1 | -1)[][] = piece.kind === 'O' ? [[]] : [[], [1], [1, 1], [-1]];
  for (const sequence of turns) {
    let turned: Piece | null = { ...piece };
    for (const dir of sequence) turned = turned && turn(board, turned, dir);
    if (!turned) continue;
    for (const dx of [-1, 1]) {
      const at = { ...turned };
      for (;;) {
        const key = `${at.rotation},${at.x}`;
        if (!found.has(key)) {
          const y = landing(board, at);
          const score = evaluate(board, at, y, stacking);
          found.set(key, { rotation: at.rotation, x: at.x, y, score });
        }
        if (!board.fits(at.kind, at.rotation, at.x + dx, at.y)) break;
        at.x += dx;
      }
    }
  }
  return [...found.values()].sort((a, b) => b.score - a.score);
}

const grid = new Uint8Array(COLS * ROWS);
const kept = new Uint8Array(COLS * ROWS);

/** How good the well looks with the piece dropped at row `y` and full rows cleared. */
export function evaluate(board: Board, piece: Piece, y: number, stacking = false): number {
  for (let i = 0; i < grid.length; i++) grid[i] = board.cells[i] ? 1 : 0;
  let top = ROWS;
  let bottom = 0;
  let inWell = 0;
  for (const cell of cellsOf(piece.kind, piece.rotation)) {
    const row = y + cell.y;
    const x = piece.x + cell.x;
    grid[row * COLS + x] = 2;
    if (x === WELL) inWell++;
    top = Math.min(top, row);
    bottom = Math.max(bottom, row);
  }
  // A piece left above the well ends the game.
  if (bottom < HIDDEN) return -1e6;

  // Clear full rows, counting the piece's own blocks in them.
  let cleared = 0;
  let pieceCells = 0;
  kept.fill(0);
  let to = ROWS - 1;
  for (let row = ROWS - 1; row >= 0; row--) {
    let full = true;
    let own = 0;
    for (let x = 0; x < COLS; x++) {
      const cell = grid[row * COLS + x] ?? 0;
      if (cell === 0) full = false;
      if (cell === 2) own++;
    }
    if (full) {
      cleared++;
      pieceCells += own;
      continue;
    }
    kept.set(grid.subarray(row * COLS, row * COLS + COLS), to * COLS);
    to--;
  }
  const filled = (x: number, row: number) =>
    x < 0 || x >= COLS || row >= ROWS || (row >= 0 && (kept[row * COLS + x] ?? 0) !== 0);

  let rowTransitions = 0;
  for (let row = 0; row < ROWS; row++) {
    let last = true;
    for (let x = 0; x <= COLS; x++) {
      const solid = filled(x, row);
      if (solid !== last) rowTransitions++;
      last = solid;
    }
  }
  let columnTransitions = 0;
  let holes = 0;
  let wells = 0;
  for (let x = 0; x < COLS; x++) {
    let last = true;
    for (let row = ROWS - 1; row >= 0; row--) {
      const solid = filled(x, row);
      if (solid !== last) columnTransitions++;
      last = solid;
    }
    let roofed = false;
    for (let row = 0; row < ROWS; row++) {
      if (filled(x, row)) roofed = true;
      else if (roofed) holes++;
      if (stacking && x === WELL) continue;
      if (!filled(x, row) && filled(x - 1, row) && filled(x + 1, row)) {
        for (let k = row; k < ROWS && !filled(x, k); k++) wells++;
      }
    }
  }
  const height = ROWS - (top + bottom) / 2;
  const well = !stacking ? 0 : cleared === 4 ? TETRIS : -WELL_FILL * inWell;
  return (
    well +
    LANDING * height +
    ERODED * cleared * pieceCells +
    ROW_TRANSITIONS * rowTransitions +
    COLUMN_TRANSITIONS * columnTransitions +
    HOLES * holes +
    WELLS * wells
  );
}

/** Rows the stack stands above the floor. */
function stackHeight(board: Board): number {
  for (let row = 0; row < ROWS; row++) {
    for (let x = 0; x < COLS; x++) if (board.get(x, row)) return ROWS - row;
  }
  return 0;
}

export const bot = defineBot(BlockDropGame, (game, input, context) => {
  const keys = new Keys(input);
  let stamina = new Stamina(TIRE_AFTER);
  /** The piece being steered, where it's going, and seconds until the next key. */
  let current: Piece | null = null;
  let target: Placement | null = null;
  let wait = 0;
  /** The turn and column before the last key, to notice it didn't move. */
  let before = '';
  let stuck = 0;
  let replanned = false;
  let lines = 0;
  let danger = false;
  let lastRemark = -Infinity;
  /** Seconds the game has sat on a screen the bot moves on from. */
  let idle = 0;
  let idleFor = 0.6 + Math.random() * 0.6;

  const say = (event: string, details?: Record<string, string>) => {
    if (stamina.played - lastRemark < QUIET) return;
    lastRemark = stamina.played;
    context.say(event, details);
  };

  // A new game starts fresh.
  let status = game.status.value;
  const unsubscribe = game.status.subscribe(() => {
    const next = game.status.value;
    if (next === 'playing' && status !== 'paused') {
      stamina = new Stamina(TIRE_AFTER);
      current = null;
      target = null;
      lines = 0;
      danger = false;
      lastRemark = -Infinity;
    }
    status = next;
    idle = 0;
    idleFor = next === 'paused' ? 1.5 : 0.6 + Math.random() * 0.6;
  });

  const plan = (piece: Piece, fresh: boolean) => {
    const stacking = stackHeight(game.board) <= STACK_UNTIL;
    const options = placements(game.board, piece, stacking);
    let choice = options[0] ?? null;
    if (fresh && options.length > 1 && stamina.slip(0.01)) {
      // Misjudges the stack and settles for something worse.
      choice = options[1 + Math.floor(Math.random() * Math.min(3, options.length - 1))] ?? choice;
      say('slip');
    } else if (fresh && choice && stamina.slip(0.008)) {
      // One tap too many, or too few.
      const off = Math.random() < 0.5 ? -1 : 1;
      const best = choice;
      const nudged = options.find((o) => o.rotation === best.rotation && o.x === best.x + off);
      if (nudged) {
        choice = nudged;
        say('slip');
      }
    }
    target = choice;
    stuck = 0;
    before = '';
  };

  const press = (code: string, piece: Piece) => {
    keys.tap(code);
    before = `${piece.rotation},${piece.x}`;
    wait = stamina.delay(0.075, 0.13);
  };

  return {
    step(dt) {
      keys.step();
      if (game.status.value !== 'playing') return;
      stamina.update(dt);

      const cleared = game.lines.value - lines;
      lines = game.lines.value;
      if (cleared >= 4) say('big-play', { what: 'four lines at once' });

      const piece = game.piece;
      if (!piece || game.clearing) return;
      if (piece !== current) {
        current = piece;
        replanned = false;
        const height = stackHeight(game.board);
        if (height >= HIGH) danger = true;
        else if (danger && height <= SAFE) {
          danger = false;
          say('close-call');
        }
        plan(piece, true);
        // Seeing the new piece and deciding takes a moment.
        wait = stamina.delay(0.12, 0.3);
        return;
      }
      wait -= dt;
      if (wait > 0 || !target) return;

      // A key that didn't move the piece: it is blocked, often by the
      // stack it fell onto. Think again from here, then just drop it.
      if (before === `${piece.rotation},${piece.x}`) stuck++;
      if (stuck >= 2) {
        if (!replanned) {
          replanned = true;
          plan(piece, false);
        } else {
          target = { ...target, rotation: piece.rotation, x: piece.x };
        }
      }

      const turns = (target.rotation - piece.rotation + 4) % 4;
      if (turns !== 0) press(turns === 3 ? 'KeyZ' : 'ArrowUp', piece);
      else if (piece.x !== target.x) press(piece.x < target.x ? 'ArrowRight' : 'ArrowLeft', piece);
      else {
        keys.tap('Space');
        target = null;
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
