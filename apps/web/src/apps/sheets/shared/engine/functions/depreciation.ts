import { isCellError, type CellError } from '../../model/values';

import { readBasis, readDate, systemOf, yearFrac } from './dayCount';
import { DIV0, NUM, numericFunction } from './financeArgs';
import { registerFunctions, type CallContext } from './registry';

/**
 * Depreciation: straight-line, sum-of-years, fixed- and double-declining
 * balance, and the French accounting AMORLINC and AMORDEGRC. The
 * declining-balance arithmetic follows LibreOffice's, which matches Excel.
 */

/** Double- (or `factor`-) declining balance for one whole period. */
function ddb(cost: number, salvage: number, life: number, period: number, factor: number): number {
  let rate = factor / life;
  let oldValue: number;
  if (rate >= 1) {
    rate = 1;
    oldValue = period === 1 ? cost : 0;
  } else {
    oldValue = cost * (1 - rate) ** (period - 1);
  }
  const newValue = cost * (1 - rate) ** period;
  const value = newValue < salvage ? oldValue - salvage : oldValue - newValue;
  return Math.max(value, 0);
}

/**
 * Declining balance over the first `period` periods (the last one maybe
 * partial), switching to straight line once that gives more.
 */
function interVdb(
  cost: number,
  salvage: number,
  life: number,
  remainingLife: number,
  period: number,
  factor: number,
): number {
  const end = Math.ceil(period);
  let left = cost - salvage;
  let straight = 0;
  let switched = false;
  let total = 0;
  for (let i = 1; i <= end; i++) {
    let term: number;
    if (switched) {
      term = straight;
    } else {
      const declining = ddb(cost, salvage, life, i, factor);
      straight = left / (remainingLife - (i - 1));
      if (straight > declining) {
        term = straight;
        switched = true;
      } else {
        term = declining;
        left -= declining;
      }
    }
    if (i === end) term *= period + 1 - end;
    total += term;
  }
  return total;
}

function vdb(
  cost: number,
  salvage: number,
  life: number,
  start: number,
  end: number,
  factor: number,
  noSwitch: boolean,
): number {
  const intStart = Math.floor(start);
  const intEnd = Math.ceil(end);
  if (noSwitch) {
    let total = 0;
    for (let i = intStart + 1; i <= intEnd; i++) {
      let term = ddb(cost, salvage, life, i, factor);
      if (i === intStart + 1) term *= Math.min(end, intStart + 1) - start;
      else if (i === intEnd) term *= end + 1 - intEnd;
      total += term;
    }
    return total;
  }
  // Take off the parts of partial first and last periods.
  let part = 0;
  if (start !== intStart) {
    const value = cost - interVdb(cost, salvage, life, life, intStart, factor);
    part += (start - intStart) * interVdb(value, salvage, life, life - intStart, 1, factor);
  }
  if (end !== intEnd) {
    const from = intEnd - 1;
    const value = cost - interVdb(cost, salvage, life, life, from, factor);
    part += (intEnd - end) * interVdb(value, salvage, life, life - from, 1, factor);
  }
  const value = cost - interVdb(cost, salvage, life, life, intStart, factor);
  return interVdb(value, salvage, life, life - intStart, intEnd - intStart, factor) - part;
}

/** Rounds to a whole number, halves away from zero. */
const roundWhole = (n: number): number => Math.sign(n) * Math.round(Math.abs(n));

/** What AMORLINC and AMORDEGRC share: the checked dates and the first, partial period's fraction of a year. */
interface AmorTerm {
  firstFraction: number;
  period: number;
}

function readAmorTerm(
  cost: number,
  purchasedArg: number,
  firstPeriodArg: number,
  salvage: number,
  periodArg: number,
  rate: number,
  basisArg: number,
  ctx: CallContext,
): AmorTerm | CellError {
  const system = systemOf(ctx.date1904);
  const purchased = readDate(purchasedArg, system);
  if (isCellError(purchased)) return purchased;
  const firstPeriod = readDate(firstPeriodArg, system);
  if (isCellError(firstPeriod)) return firstPeriod;
  const basis = readBasis(basisArg);
  if (isCellError(basis)) return basis;
  const period = Math.trunc(periodArg);
  if (basis === 2 || purchased > firstPeriod || cost < 0 || salvage < 0 || salvage > cost)
    return NUM;
  if (period < 0 || rate <= 0) return NUM;
  return { firstFraction: yearFrac(purchased, firstPeriod, basis, system), period };
}

function amorlinc(cost: number, salvage: number, rate: number, term: AmorTerm): number {
  const yearly = cost * rate;
  const first = term.firstFraction * rate * cost;
  const fullPeriods = Math.max(Math.trunc((cost - salvage - first) / yearly), 0);
  if (term.period === 0) return first;
  if (term.period <= fullPeriods) return yearly;
  if (term.period === fullPeriods + 1) return cost - salvage - yearly * fullPeriods - first;
  return 0;
}

function amordegrc(cost: number, salvage: number, rate: number, term: AmorTerm): number {
  const life = 1 / rate;
  const coefficient = life < 3 ? 1 : life < 5 ? 1.5 : life <= 6 ? 2 : 2.5;
  const degressive = rate * coefficient;
  let depreciation = roundWhole(term.firstFraction * degressive * cost);
  let value = cost - depreciation;
  let rest = value - salvage;
  for (let n = 0; n < term.period; n++) {
    depreciation = roundWhole(degressive * value);
    rest -= depreciation;
    if (rest < 0) return term.period - n <= 1 ? roundWhole(value * 0.5) : 0;
    value -= depreciation;
  }
  return depreciation;
}

/** Excel refuses asset lives strictly between 0 and 1, 1 and 2, 2 and 3, or 4 and 5. */
function degressiveLifeAllowed(rate: number): boolean {
  const life = 1 / rate;
  return !((life > 0 && life < 3 && !Number.isInteger(life)) || (life > 4 && life < 5));
}

registerFunctions([
  numericFunction(
    'SLN',
    3,
    [undefined, undefined, undefined],
    ([cost = 0, salvage = 0, life = 0]) => (life === 0 ? DIV0 : (cost - salvage) / life),
  ),
  numericFunction(
    'SYD',
    4,
    [undefined, undefined, undefined, undefined],
    ([cost = 0, salvage = 0, life = 0, per = 0]) => {
      if (life <= 0 || per <= 0 || per > life) return NUM;
      return ((cost - salvage) * (life - per + 1) * 2) / (life * (life + 1));
    },
  ),
  numericFunction(
    'DB',
    4,
    [undefined, undefined, undefined, undefined, 12],
    ([cost = 0, salvage = 0, life = 0, period = 0, monthArg = 12]) => {
      const month = Math.trunc(monthArg);
      if (month < 1 || month > 12 || life <= 0 || period <= 0 || period > life + 1) return NUM;
      if (cost < 0 || salvage < 0) return NUM;
      if (cost === 0) return 0;
      const rate = Math.round((1 - (salvage / cost) ** (1 / life)) * 1000) / 1000;
      let value = (cost * rate * month) / 12;
      let total = value;
      for (let i = 2; i <= period; i++) {
        value =
          i === life + 1 ? ((cost - total) * rate * (12 - month)) / 12 : (cost - total) * rate;
        total += value;
      }
      return value;
    },
  ),
  numericFunction(
    'DDB',
    4,
    [undefined, undefined, undefined, undefined, 2],
    ([cost = 0, salvage = 0, life = 0, period = 0, factor = 2]) => {
      if (cost < 0 || salvage < 0 || factor <= 0 || salvage > cost) return NUM;
      if (period < 1 || period > life) return NUM;
      return ddb(cost, salvage, life, period, factor);
    },
  ),
  numericFunction(
    'VDB',
    5,
    [undefined, undefined, undefined, undefined, undefined, 2, 0],
    ([cost = 0, salvage = 0, life = 0, start = 0, end = 0, factor = 2, noSwitch = 0]) => {
      if (start < 0 || end < start || end > life || cost < 0 || salvage > cost) return NUM;
      if (factor <= 0 || life <= 0) return NUM;
      return vdb(cost, salvage, life, start, end, factor, noSwitch !== 0);
    },
  ),
  numericFunction(
    'AMORLINC',
    6,
    [undefined, undefined, undefined, undefined, undefined, undefined, 0],
    ([cost = 0, purchased = 0, first = 0, salvage = 0, period = 0, rate = 0, basis = 0], ctx) => {
      const term = readAmorTerm(cost, purchased, first, salvage, period, rate, basis, ctx);
      return isCellError(term) ? term : amorlinc(cost, salvage, rate, term);
    },
  ),
  numericFunction(
    'AMORDEGRC',
    6,
    [undefined, undefined, undefined, undefined, undefined, undefined, 0],
    ([cost = 0, purchased = 0, first = 0, salvage = 0, period = 0, rate = 0, basis = 0], ctx) => {
      const term = readAmorTerm(cost, purchased, first, salvage, period, rate, basis, ctx);
      if (isCellError(term)) return term;
      if (!degressiveLifeAllowed(rate)) return NUM;
      return amordegrc(cost, salvage, rate, term);
    },
  ),
]);
