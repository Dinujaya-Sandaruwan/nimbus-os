import type { CellAddress, CellInput } from '../../shared/engine/engine';
import { cellName } from '../../shared/model/address';

import { hasFormula, type WhatIfHost } from './host';

export const MUST_CONTAIN_FORMULA = 'Cell must contain a formula.';
export const MUST_CONTAIN_VALUE = 'Cell must contain a value.';

/** Data > What-If Analysis > Goal Seek: Set cell, To value, By changing cell. */
export interface GoalSeekRequest {
  setCell: CellAddress;
  target: number;
  changingCell: CellAddress;
  /** File > Options > Formulas: Maximum Iterations (100) and Maximum Change (0.001). */
  maxIterations?: number;
  maxChange?: number;
}

/** Excel's refusals before seeking: the set cell needs a formula, the changing cell a constant. */
export function checkGoalSeek(host: WhatIfHost, request: GoalSeekRequest): string | undefined {
  if (!hasFormula(host, request.setCell)) return MUST_CONTAIN_FORMULA;
  if (hasFormula(host, request.changingCell)) return MUST_CONTAIN_VALUE;
  return undefined;
}

interface Point {
  x: number;
  f: number;
}

/**
 * A Goal Seek in progress, a trial at a time so the status dialog can
 * Step and Pause: secant steps toward the target, falling back to
 * bisection once a trial lands either side of it, or when a step would
 * leave the bracket or meets an error. It stops when the set cell is
 * within Maximum Change of the target, or after Maximum Iterations,
 * leaving the changing cell at its best trial.
 */
export class GoalSeek {
  readonly original: CellInput;
  iterations = 0;
  done = false;
  found = false;
  private readonly maxIterations: number;
  private readonly tolerance: number;
  private prev?: Point;
  private last?: Point;
  private best?: Point;
  private low?: Point;
  private high?: Point;
  private failed?: number;

  constructor(
    private readonly host: WhatIfHost,
    readonly request: GoalSeekRequest,
  ) {
    this.original = host.getInput(request.changingCell);
    this.maxIterations = request.maxIterations ?? 100;
    this.tolerance = request.maxChange ?? 0.001;
    const start = typeof this.original === 'number' ? this.original : 0;
    const f = this.error();
    if (f === undefined) return;
    this.note({ x: start, f });
    if (Math.abs(f) <= this.tolerance) [this.done, this.found] = [true, true];
  }

  /** "Goal Seeking with Cell B3 found a solution." or "...may not have found a solution." */
  get status(): string {
    const name = cellName(this.request.setCell.row, this.request.setCell.col);
    const outcome = !this.done
      ? `Iteration #${String(this.iterations)}`
      : this.found
        ? 'found a solution.'
        : 'may not have found a solution.';
    return `Goal Seeking with Cell ${name}\n${outcome}`;
  }

  /** The set cell's value now: the dialog's Current value. */
  get current() {
    return this.host.getValue(this.request.setCell);
  }

  /** One trial; true once the seek is over. */
  step(): boolean {
    if (this.done) return true;
    this.iterations++;
    const x = this.propose();
    this.host.setInput(this.request.changingCell, x);
    this.host.recalc();
    const f = this.error();
    if (f === undefined || !Number.isFinite(x)) this.failed = x;
    else {
      this.failed = undefined;
      this.note({ x, f });
      if (Math.abs(f) <= this.tolerance) [this.done, this.found] = [true, true];
    }
    if (!this.done && this.iterations >= this.maxIterations) {
      this.done = true;
      if (this.best && this.best.x !== x) {
        this.host.setInput(this.request.changingCell, this.best.x);
        this.host.recalc();
      }
    }
    return this.done;
  }

  /** Runs every trial left. */
  run(): this {
    while (!this.step());
    return this;
  }

  /** Cancel: the changing cell gets back what it held. */
  cancel(): void {
    this.done = true;
    this.host.setInput(this.request.changingCell, this.original);
    this.host.recalc();
  }

  private error(): number | undefined {
    const value = this.host.getValue(this.request.setCell);
    return typeof value === 'number' ? value - this.request.target : undefined;
  }

  private note(point: Point) {
    this.prev = this.last;
    this.last = point;
    if (!this.best || Math.abs(point.f) < Math.abs(this.best.f)) this.best = point;
    if (point.f < 0 && (!this.low || Math.abs(point.f) <= Math.abs(this.low.f))) this.low = point;
    if (point.f > 0 && (!this.high || Math.abs(point.f) <= Math.abs(this.high.f)))
      this.high = point;
  }

  private propose(): number {
    const last = this.last ?? { x: 0, f: NaN };
    if (this.failed !== undefined) return (this.failed + last.x) / 2;
    const { low, high, prev } = this;
    const bracket = low && high ? [Math.min(low.x, high.x), Math.max(low.x, high.x)] : undefined;
    let next: number;
    if (prev && last.f !== prev.f) next = last.x - (last.f * (last.x - prev.x)) / (last.f - prev.f);
    else if (!prev) next = last.x + (last.x === 0 ? 0.01 : Math.abs(last.x) * 0.01);
    else next = last.x + 2 * (last.x - prev.x || 0.01);
    if (bracket && low && high) {
      const [a = 0, b = 0] = bracket;
      if (!(next > a && next < b)) next = (low.x + high.x) / 2;
    }
    return Number.isFinite(next) ? next : last.x + 1;
  }
}
