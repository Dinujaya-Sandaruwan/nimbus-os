/**
 * Working out a minefield from what a player can see: the opened numbers
 * and which cells are still covered, never where the mines are. Simple
 * rules find most safe cells and mines; when they run out, every way the
 * mines could lie around the numbers is counted to give each covered cell
 * its chance of hiding a mine.
 */
import { OPEN, type Board } from './board';

export interface Deductions {
  safe: Set<number>;
  mines: Set<number>;
}

/** An opened number's covered, undecided neighbours and how many mines are among them. */
interface Constraint {
  cells: number[];
  need: number;
}

/** The numbers' constraints, given what is already known. */
function constraints(board: Board, known: Deductions): Constraint[] {
  const out: Constraint[] = [];
  for (let i = 0; i < board.size; i++) {
    if (board.state[i] !== OPEN || board.count[i] === 0) continue;
    const cells: number[] = [];
    let need = board.count[i] ?? 0;
    for (const n of board.neighbours(i)) {
      if (board.state[n] === OPEN || known.safe.has(n)) continue;
      if (known.mines.has(n)) need--;
      else cells.push(n);
    }
    if (cells.length > 0) out.push({ cells, need });
  }
  return out;
}

/** Covered cells not yet known to be safe or mined. */
function undecided(board: Board, known: Deductions): number[] {
  const out: number[] = [];
  for (let i = 0; i < board.size; i++) {
    if (board.state[i] !== OPEN && !known.safe.has(i) && !known.mines.has(i)) out.push(i);
  }
  return out;
}

/**
 * Safe cells and mines that follow for certain: a number with all its
 * mines found (or as many covered cells as mines), one number's cells
 * inside another's, and the count of mines left.
 */
export function deduce(board: Board): Deductions {
  const known: Deductions = { safe: new Set(), mines: new Set() };
  if (!board.planted) return known;
  const learn = (cells: Iterable<number>, mine: boolean) => {
    let changed = false;
    for (const cell of cells) {
      const set = mine ? known.mines : known.safe;
      if (set.has(cell)) continue;
      set.add(cell);
      changed = true;
    }
    return changed;
  };

  for (let changed = true; changed;) {
    changed = false;
    const rules = constraints(board, known);
    for (const { cells, need } of rules) {
      if (need === 0) changed = learn(cells, false) || changed;
      else if (need === cells.length) changed = learn(cells, true) || changed;
    }
    if (changed) continue;

    // Pairs of numbers sharing cells: the difference in their mines has
    // to fit in the cells only one of them touches.
    const byCell = new Map<number, Constraint[]>();
    for (const rule of rules) {
      for (const cell of rule.cells) byCell.set(cell, [...(byCell.get(cell) ?? []), rule]);
    }
    for (const a of rules) {
      const others = new Set(a.cells.flatMap((cell) => byCell.get(cell) ?? []));
      for (const b of others) {
        if (a === b) continue;
        const onlyA = a.cells.filter((cell) => !b.cells.includes(cell));
        const onlyB = b.cells.filter((cell) => !a.cells.includes(cell));
        if (b.need - a.need === onlyB.length) {
          changed = learn(onlyB, true) || changed;
          changed = learn(onlyA, false) || changed;
        }
      }
    }
    if (changed) continue;

    // The mines left over: none, or one under every covered cell.
    const rest = undecided(board, known);
    const left = board.mines - known.mines.size;
    if (rest.length > 0 && left === 0) changed = learn(rest, false);
    else if (rest.length > 0 && left === rest.length) changed = learn(rest, true);
  }
  return known;
}

/** More undecided cells than this in one group are too many to count through. */
const MAX_GROUP = 36;
/** Arrangements to count in one group before giving up on it. */
const MAX_ARRANGEMENTS = 400_000;

/** For one group of linked cells: arrangements by mine count, and how often each cell is a mine. */
interface Tally {
  cells: number[];
  ways: number[];
  hits: number[][];
}

/** Counts every arrangement of mines in a group that agrees with its numbers. */
function tally(cells: number[], rules: Constraint[]): Tally | null {
  const index = new Map(cells.map((cell, i) => [cell, i]));
  const ruleIndex = rules.map((rule) => rule.cells.map((cell) => index.get(cell) ?? 0));
  const ofCell: number[][] = cells.map(() => []);
  ruleIndex.forEach((members, r) => members.forEach((i) => ofCell[i]?.push(r)));
  const placed = rules.map(() => 0);
  const open = rules.map((rule) => rule.cells.length);
  const mine = cells.map(() => 0);
  const result: Tally = { cells, ways: [], hits: [] };
  let found = 0;

  const fits = (i: number, value: number) =>
    (ofCell[i] ?? []).every((r) => {
      const now = (placed[r] ?? 0) + value;
      const need = rules[r]?.need ?? 0;
      return now <= need && now + (open[r] ?? 0) - 1 >= need;
    });

  const visit = (i: number, mines: number): boolean => {
    if (found > MAX_ARRANGEMENTS) return false;
    if (i === cells.length) {
      found++;
      result.ways[mines] = (result.ways[mines] ?? 0) + 1;
      const hits = (result.hits[mines] ??= cells.map(() => 0));
      mine.forEach((m, k) => (hits[k] = (hits[k] ?? 0) + m));
      return true;
    }
    for (const value of [0, 1]) {
      if (!fits(i, value)) continue;
      mine[i] = value;
      for (const r of ofCell[i] ?? []) {
        placed[r] = (placed[r] ?? 0) + value;
        open[r] = (open[r] ?? 0) - 1;
      }
      const ok = visit(i + 1, mines + value);
      for (const r of ofCell[i] ?? []) {
        placed[r] = (placed[r] ?? 0) - value;
        open[r] = (open[r] ?? 0) + 1;
      }
      mine[i] = 0;
      if (!ok) return false;
    }
    return true;
  };
  return visit(0, 0) ? result : null;
}

/** ln(n!) for the numbers of ways to scatter mines over the cells away from the numbers. */
function lnFactorial(n: number): number {
  let sum = 0;
  for (let k = 2; k <= n; k++) sum += Math.log(k);
  return sum;
}

/** Multiplies two distributions over mine counts. */
function convolve(a: number[], b: number[]): number[] {
  const out: number[] = [];
  // Gaps (counts with no arrangements) are skipped.
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] = (out[i + j] ?? 0) + x * y)));
  return out;
}

/**
 * The chance that each undecided covered cell hides a mine, from every
 * arrangement of the mines left that agrees with the numbers.
 */
export function risks(board: Board, known: Deductions): Map<number, number> {
  const rest = undecided(board, known);
  const rules = constraints(board, known);
  const left = board.mines - known.mines.size;
  const out = new Map<number, number>();
  if (rest.length === 0) return out;

  // Cells next to a number, in groups linked by shared numbers.
  const group = new Map<number, number>();
  const groups: { cells: number[]; rules: Constraint[] }[] = [];
  for (const rule of rules) {
    const joined = new Set(
      rule.cells.map((cell) => group.get(cell)).filter((g) => g !== undefined),
    );
    const target = { cells: [] as number[], rules: [rule] };
    for (const g of joined) {
      const old = groups[g];
      if (!old) continue;
      target.cells.push(...old.cells);
      target.rules.push(...old.rules);
      old.cells = [];
      old.rules = [];
    }
    for (const cell of rule.cells) if (!target.cells.includes(cell)) target.cells.push(cell);
    groups.push(target);
    for (const cell of target.cells) group.set(cell, groups.length - 1);
  }
  const live = groups.filter((g) => g.cells.length > 0);
  const inside = rest.filter((cell) => !group.has(cell));

  const tallies = live.map((g) => (g.cells.length > MAX_GROUP ? null : tally(g.cells, g.rules)));
  if (tallies.some((t) => t === null)) {
    // Too many to count: each cell as risky as its most crowded number.
    for (const cell of rest) out.set(cell, left / rest.length);
    for (const rule of rules) {
      for (const cell of rule.cells) {
        out.set(cell, Math.max(out.get(cell) ?? 0, rule.need / rule.cells.length));
      }
    }
    return out;
  }
  const counted = tallies as Tally[];

  // Ways to scatter k mines over the cells away from the numbers, scaled
  // so the largest is 1 (the counts themselves can overflow).
  const lnInside = lnFactorial(inside.length);
  const scatter: number[] = [];
  let top = -Infinity;
  const ln: number[] = [];
  for (let k = 0; k <= left; k++) {
    ln[k] =
      k <= inside.length ? lnInside - lnFactorial(k) - lnFactorial(inside.length - k) : -Infinity;
    top = Math.max(top, ln[k] ?? -Infinity);
  }
  for (let k = 0; k <= left; k++) scatter[k] = Math.exp((ln[k] ?? -Infinity) - top);
  const spread = (frontier: number) => (frontier <= left ? (scatter[left - frontier] ?? 0) : 0);

  const all = counted.reduce((acc, t) => convolve(acc, t.ways), [1]);
  let total = 0;
  let insideMines = 0;
  all.forEach((ways, m) => {
    const weight = ways * spread(m);
    total += weight;
    insideMines += weight * (left - m);
  });
  if (total === 0) return out;

  counted.forEach((t, g) => {
    const others = counted.reduce((acc, u, h) => (h === g ? acc : convolve(acc, u.ways)), [1]);
    const chance = t.cells.map(() => 0);
    t.hits.forEach((hits, m) => {
      let weight = 0;
      others.forEach((ways, o) => (weight += ways * spread(m + o)));
      hits.forEach((h, k) => (chance[k] = (chance[k] ?? 0) + h * weight));
    });
    t.cells.forEach((cell, k) => out.set(cell, (chance[k] ?? 0) / total));
  });
  if (inside.length > 0) {
    const chance = insideMines / total / inside.length;
    for (const cell of inside) out.set(cell, chance);
  }
  return out;
}
