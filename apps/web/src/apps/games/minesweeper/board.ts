/**
 * The minefield itself, with no drawing or timing: where the mines are,
 * what each cell shows, and the rules for opening, marking and chording.
 */

export type Difficulty = 'beginner' | 'intermediate' | 'expert';

export interface Level {
  name: string;
  cols: number;
  rows: number;
  mines: number;
}

export const LEVELS: Record<Difficulty, Level> = {
  beginner: { name: 'Beginner', cols: 9, rows: 9, mines: 10 },
  intermediate: { name: 'Intermediate', cols: 16, rows: 16, mines: 40 },
  expert: { name: 'Expert', cols: 30, rows: 16, mines: 99 },
};

export const DIFFICULTIES = Object.keys(LEVELS) as Difficulty[];

/** What the player sees on a cell. */
export const HIDDEN = 0;
export const OPEN = 1;
export const FLAG = 2;
export const QUESTION = 3;

export class Board {
  readonly cols: number;
  readonly rows: number;
  readonly mines: number;
  readonly size: number;
  /** 1 where a mine is. */
  readonly mine: Uint8Array;
  /** Mines next to each cell. */
  readonly count: Uint8Array;
  /** HIDDEN, OPEN, FLAG or QUESTION. */
  readonly state: Uint8Array;
  /** Whether the mines are down yet; they go down on the first opening. */
  planted = false;
  opened = 0;
  flags = 0;

  constructor(level: Level) {
    this.cols = level.cols;
    this.rows = level.rows;
    this.mines = level.mines;
    this.size = level.cols * level.rows;
    this.mine = new Uint8Array(this.size);
    this.count = new Uint8Array(this.size);
    this.state = new Uint8Array(this.size);
  }

  /** The cells around `index` (up to eight). */
  neighbours(index: number): number[] {
    const x = index % this.cols;
    const y = (index - x) / this.cols;
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < this.cols && ny < this.rows) out.push(ny * this.cols + nx);
      }
    }
    return out;
  }

  /**
   * Lays the mines, keeping `safe` and its neighbours clear so the first
   * click always opens an area.
   */
  plant(safe: number, random: () => number = Math.random): void {
    const keepClear = new Set([safe, ...this.neighbours(safe)]);
    // Too small a board to keep the whole area clear: keep just the cell.
    if (this.size - keepClear.size < this.mines) keepClear.clear();
    keepClear.add(safe);
    const spots: number[] = [];
    for (let i = 0; i < this.size; i++) if (!keepClear.has(i)) spots.push(i);
    // A partial Fisher–Yates shuffle picks the mines.
    for (let i = 0; i < this.mines && i < spots.length; i++) {
      const j = i + Math.floor(random() * (spots.length - i));
      const a = spots[i] ?? 0;
      const b = spots[j] ?? 0;
      spots[i] = b;
      spots[j] = a;
      this.mine[b] = 1;
    }
    for (let i = 0; i < this.size; i++) {
      this.count[i] = this.neighbours(i).reduce((sum, n) => sum + (this.mine[n] ?? 0), 0);
    }
    this.planted = true;
  }

  isMine(index: number): boolean {
    return this.mine[index] === 1;
  }

  isOpen(index: number): boolean {
    return this.state[index] === OPEN;
  }

  /** Whether a click there would open it (flags protect a cell). */
  canOpen(index: number): boolean {
    const state = this.state[index];
    return state === HIDDEN || state === QUESTION;
  }

  /**
   * Opens a cell, and the area around it when it has no mines nearby.
   * Returns the cells opened with how far each is from the start (for the
   * ripple), or the mine if one was hit.
   */
  open(index: number): { opened: [cell: number, depth: number][]; hit: number | null } {
    if (!this.canOpen(index)) return { opened: [], hit: null };
    if (!this.planted) this.plant(index);
    if (this.isMine(index)) {
      this.state[index] = OPEN;
      return { opened: [], hit: index };
    }
    const opened: [number, number][] = [[index, 0]];
    this.state[index] = OPEN;
    // Breadth first, so depth grows outward from the click; the list is
    // its own queue, as the loop visits cells pushed while it runs.
    for (const [cell, depth] of opened) {
      this.opened++;
      if (this.count[cell] !== 0) continue;
      for (const n of this.neighbours(cell)) {
        if (!this.canOpen(n) || this.isMine(n)) continue;
        this.state[n] = OPEN;
        opened.push([n, depth + 1]);
      }
    }
    return { opened, hit: null };
  }

  /** Flags around an opened number, and the covered cells a chord would open. */
  chordTargets(index: number): { flags: number; covered: number[] } {
    let flags = 0;
    const covered: number[] = [];
    for (const n of this.neighbours(index)) {
      const state = this.state[n];
      if (state === FLAG) flags++;
      else if (state !== OPEN) covered.push(n);
    }
    return { flags, covered };
  }

  /** Whether chording `index` would open anything. */
  canChord(index: number): boolean {
    if (!this.isOpen(index) || this.count[index] === 0) return false;
    const { flags, covered } = this.chordTargets(index);
    return flags === this.count[index] && covered.length > 0;
  }

  /**
   * Cycles a covered cell: hidden → flag → (question →) hidden. Returns
   * the new state, or null for an opened cell.
   */
  mark(index: number, questions: boolean): number | null {
    const state = this.state[index];
    let next: number;
    if (state === HIDDEN) next = FLAG;
    else if (state === FLAG) next = questions ? QUESTION : HIDDEN;
    else if (state === QUESTION) next = HIDDEN;
    else return null;
    if (state === FLAG) this.flags--;
    if (next === FLAG) this.flags++;
    this.state[index] = next;
    return next;
  }

  /** Every safe cell is open. */
  get cleared(): boolean {
    return this.opened === this.size - this.mines;
  }

  /** Flags every mine, as when the board is cleared; returns the ones it flagged. */
  flagAllMines(): number[] {
    const flagged: number[] = [];
    for (let i = 0; i < this.size; i++) {
      if (!this.isMine(i) || this.state[i] === FLAG) continue;
      this.state[i] = FLAG;
      this.flags++;
      flagged.push(i);
    }
    return flagged;
  }
}
