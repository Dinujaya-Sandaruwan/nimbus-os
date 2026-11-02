import { cellError, isCellError, type CellError, type CellValue } from './values';

/**
 * The functions a PivotTable's values, its subtotals and Data > Consolidate
 * summarize by, as `.xlsx` names them (ST_DataConsolidateFunction).
 */
export type SummaryFunction =
  | 'sum'
  | 'count'
  | 'average'
  | 'max'
  | 'min'
  | 'product'
  | 'countNums'
  | 'stdDev'
  | 'stdDevp'
  | 'var'
  | 'varp';

/** The functions in the order Excel's lists show them, with their names there. */
export const SUMMARY_FUNCTIONS: readonly { id: SummaryFunction; label: string }[] = [
  { id: 'sum', label: 'Sum' },
  { id: 'count', label: 'Count' },
  { id: 'average', label: 'Average' },
  { id: 'max', label: 'Max' },
  { id: 'min', label: 'Min' },
  { id: 'product', label: 'Product' },
  { id: 'countNums', label: 'Count Numbers' },
  { id: 'stdDev', label: 'StdDev' },
  { id: 'stdDevp', label: 'StdDevp' },
  { id: 'var', label: 'Var' },
  { id: 'varp', label: 'Varp' },
];

/** A function's name as Excel shows it, as "Count Numbers". */
export function summaryLabel(fn: SummaryFunction): string {
  return SUMMARY_FUNCTIONS.find((entry) => entry.id === fn)?.label ?? fn;
}

export function isSummaryFunction(text: string | null | undefined): text is SummaryFunction {
  return SUMMARY_FUNCTIONS.some((entry) => entry.id === text);
}

const DIV0 = cellError('#DIV/0!');

/**
 * Running totals of a set of values, enough to give any summary function:
 * counts, sum, extremes, product and the spread (Welford's method, which
 * keeps variances exact for large values). Text and logicals count for
 * Count only; an error makes every other function that error, as in an
 * Excel PivotTable.
 */
export class Summary {
  /** Values that aren't empty: Count. */
  count = 0;
  /** Numbers: Count Numbers. */
  numbers = 0;
  sum = 0;
  product = 1;
  min = Infinity;
  max = -Infinity;
  private mean = 0;
  private m2 = 0;
  error: CellError | undefined;

  add(value: CellValue): void {
    if (value === null || value === '') {
      // An empty text still counts in Count, as COUNTA does.
      if (value === '') this.count++;
      return;
    }
    this.count++;
    if (isCellError(value)) {
      this.error ??= value;
      return;
    }
    if (typeof value !== 'number') return;
    this.numbers++;
    this.sum += value;
    this.product *= value;
    if (value < this.min) this.min = value;
    if (value > this.max) this.max = value;
    const delta = value - this.mean;
    this.mean += delta / this.numbers;
    this.m2 += delta * (value - this.mean);
  }

  /** Adds another summary's values to this one's. */
  merge(other: Summary): void {
    this.count += other.count;
    this.error ??= other.error;
    if (!other.numbers) return;
    const total = this.numbers + other.numbers;
    const delta = other.mean - this.mean;
    this.m2 += other.m2 + (delta * delta * this.numbers * other.numbers) / total;
    this.mean += (delta * other.numbers) / total;
    this.numbers = total;
    this.sum += other.sum;
    this.product *= other.product;
    this.min = Math.min(this.min, other.min);
    this.max = Math.max(this.max, other.max);
  }

  /** What `fn` gives for the values added. */
  result(fn: SummaryFunction): CellValue {
    if (fn === 'count') return this.count;
    if (fn === 'countNums') return this.numbers;
    if (this.error) return this.error;
    const n = this.numbers;
    switch (fn) {
      case 'sum':
        return this.sum;
      case 'average':
        return n ? this.sum / n : DIV0;
      case 'max':
        return n ? this.max : 0;
      case 'min':
        return n ? this.min : 0;
      case 'product':
        return n ? this.product : 0;
      case 'var':
        return n > 1 ? this.m2 / (n - 1) : DIV0;
      case 'varp':
        return n ? this.m2 / n : DIV0;
      case 'stdDev':
        return n > 1 ? Math.sqrt(this.m2 / (n - 1)) : DIV0;
      case 'stdDevp':
        return n ? Math.sqrt(this.m2 / n) : DIV0;
    }
  }
}

/** `fn` over `values`, as a PivotTable or Consolidate gives it. */
export function summarize(fn: SummaryFunction, values: Iterable<CellValue>): CellValue {
  const summary = new Summary();
  for (const value of values) summary.add(value);
  return summary.result(fn);
}
