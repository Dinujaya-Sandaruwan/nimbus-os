import { isCellError, type CellError } from '../../model/values';
import type { Value } from '../calcValues';
import { checkNumber } from '../coerce';

import { numberArg, optionalNumberArg } from './args';
import { cashFlows, DIV0, NUM, numberList, numericFunction, VALUE } from './financeArgs';
import { registerFunctions, type Arg, type CallContext } from './registry';

/**
 * Financial functions for loans, annuities and cash flows: the time value
 * of money (PMT, FV, PV, NPER, RATE), net present values and internal
 * rates of return, and interest-rate conversions. Payments are negative
 * and receipts positive, as in Excel; `type` 1 means payments fall at the
 * start of each period.
 */

/** Payment timing: anything but 0 means the start of the period. */
const due = (type: number): number => (type !== 0 ? 1 : 0);

/** The payment each period for a loan or annuity (PMT). */
export function pmt(rate: number, nper: number, pv: number, fv = 0, type = 0): number {
  if (rate === 0) return -(pv + fv) / nper;
  const growth = (1 + rate) ** nper;
  return (-rate * (fv + pv * growth)) / ((1 + rate * due(type)) * (growth - 1));
}

/** The value after `nper` periods (FV). */
export function fv(rate: number, nper: number, payment: number, pv = 0, type = 0): number {
  if (rate === 0) return -(pv + payment * nper);
  const growth = (1 + rate) ** nper;
  return -(pv * growth + (payment * (1 + rate * due(type)) * (growth - 1)) / rate);
}

/** The value today of future payments (PV). */
export function pv(rate: number, nper: number, payment: number, future = 0, type = 0): number {
  if (rate === 0) return -(future + payment * nper);
  const growth = (1 + rate) ** nper;
  return -(future + (payment * (1 + rate * due(type)) * (growth - 1)) / rate) / growth;
}

/** The interest part of payment `per` (IPMT). */
export function ipmt(
  rate: number,
  per: number,
  nper: number,
  presentValue: number,
  future = 0,
  type = 0,
): number {
  const payment = pmt(rate, nper, presentValue, future, type);
  let interest: number;
  if (per === 1) interest = due(type) ? 0 : -presentValue;
  else
    interest = due(type)
      ? fv(rate, per - 2, payment, presentValue, 1) - payment
      : fv(rate, per - 1, payment, presentValue, 0);
  return interest * rate;
}

/**
 * The rate per period of an annuity (RATE), by Newton's method from
 * `guess`, as Excel does; #NUM! when it doesn't settle.
 */
function rate(
  nper: number,
  payment: number,
  presentValue: number,
  future: number,
  type: number,
  guess: number,
): number | CellError {
  if (nper <= 0) return NUM;
  const t = due(type);
  let r = guess;
  for (let i = 0; i < 50; i++) {
    let f: number;
    let df: number;
    if (Math.abs(r) < 1e-10) {
      // The limit as the rate goes to 0, where the general form divides by 0.
      f = presentValue + payment * nper + future;
      df = presentValue * nper + payment * ((nper * (nper - 1)) / 2 + t * nper);
    } else {
      const growth = (1 + r) ** nper;
      const dGrowth = nper * (1 + r) ** (nper - 1);
      f = presentValue * growth + (payment * (1 + r * t) * (growth - 1)) / r + future;
      df =
        presentValue * dGrowth +
        (payment * t * (growth - 1)) / r +
        (payment * (1 + r * t) * (dGrowth * r - (growth - 1))) / (r * r);
    }
    if (!Number.isFinite(f) || !Number.isFinite(df) || df === 0) return NUM;
    const step = f / df;
    r -= step;
    if (!Number.isFinite(r) || r <= -1) return NUM;
    if (Math.abs(step) < 1e-12) return r;
  }
  return NUM;
}

/** Net present value of flows one period apart, the first a period from now. */
function npvOf(r: number, flows: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < flows.length; i++) total += (flows[i] ?? 0) / (1 + r) ** (i + 1);
  return total;
}

/** Whether flows hold a payment and a receipt, as IRR and XIRR need. */
function hasBothSigns(flows: readonly number[]): boolean {
  return flows.some((n) => n > 0) && flows.some((n) => n < 0);
}

/** Newton's method for a root of `f` with derivative `df`, or #NUM!. */
function newton(
  f: (x: number) => number,
  df: (x: number) => number,
  guess: number,
  iterations = 100,
): number | CellError {
  let x = guess;
  for (let i = 0; i < iterations; i++) {
    const value = f(x);
    const slope = df(x);
    if (!Number.isFinite(value) || !Number.isFinite(slope) || slope === 0) return NUM;
    const step = value / slope;
    x -= step;
    if (!Number.isFinite(x) || x <= -1) return NUM;
    if (Math.abs(step) <= 1e-12 * Math.max(1, Math.abs(x))) return x;
  }
  return NUM;
}

/** IRR: the rate at which flows a period apart, starting now, are worth 0. */
function irr(flows: readonly number[], guess: number): number | CellError {
  if (!hasBothSigns(flows)) return NUM;
  return newton(
    (r) => flows.reduce((sum, v, i) => sum + v / (1 + r) ** i, 0),
    (r) => flows.reduce((sum, v, i) => sum - (i * v) / (1 + r) ** (i + 1), 0),
    guess,
  );
}

/** XNPV/XIRR's flows and their years from the first date, or the error. */
function datedFlows(
  valuesArg: Arg | undefined,
  datesArg: Arg | undefined,
  ctx: CallContext,
): { values: number[]; years: number[] } | CellError {
  const values = numberList(valuesArg, ctx);
  if (isCellError(values)) return values;
  const dates = numberList(datesArg, ctx);
  if (isCellError(dates)) return dates;
  if (values.length !== dates.length || values.length === 0) return NUM;
  const start = Math.trunc(dates[0] ?? 0);
  const years: number[] = [];
  for (const date of dates) {
    const day = Math.trunc(date);
    if (day < 0) return NUM;
    if (day < start) return NUM;
    years.push((day - start) / 365);
  }
  return { values, years };
}

function xnpvOf(r: number, values: readonly number[], years: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += (values[i] ?? 0) / (1 + r) ** (years[i] ?? 0);
  return total;
}

/** The interest or principal of payments `start` to `end` (CUMIPMT, CUMPRINC). */
function cumulative(n: readonly number[], principal: boolean): number | CellError {
  const [r = 0, nper = 0, presentValue = 0, startArg = 0, endArg = 0, type = 0] = n;
  const start = Math.ceil(startArg);
  const end = Math.trunc(endArg);
  if (r <= 0 || nper <= 0 || presentValue <= 0) return NUM;
  if (start < 1 || end < 1 || start > end || end > nper) return NUM;
  if (type !== 0 && type !== 1) return NUM;
  const payment = pmt(r, nper, presentValue, 0, type);
  let total = 0;
  for (let per = start; per <= end; per++) {
    const interest = ipmt(r, per, nper, presentValue, 0, type);
    total += principal ? payment - interest : interest;
  }
  return total;
}

/** The power of ten DOLLARDE and DOLLARFR scale a fraction's denominator by. */
function fractionScale(fraction: number): number {
  return 10 ** Math.ceil(Math.log10(fraction));
}

function dollar(n: readonly number[], toDecimal: boolean): number | CellError {
  const [value = 0, fractionArg = 0] = n;
  const fraction = Math.trunc(fractionArg);
  if (fraction < 0) return NUM;
  if (fraction === 0) return DIV0;
  const whole = Math.trunc(value);
  const part = value - whole;
  const scale = fractionScale(fraction);
  const result = toDecimal ? whole + (part * scale) / fraction : whole + (part * fraction) / scale;
  // Strip the floating-point noise the scaling adds (1.02 * 100 is 102.00000000000001).
  return Number(result.toPrecision(15));
}

registerFunctions([
  numericFunction(
    'PMT',
    3,
    [undefined, undefined, undefined, 0, 0],
    ([r = 0, nper = 0, p = 0, f = 0, t = 0]) => (nper === 0 ? NUM : pmt(r, nper, p, f, t)),
  ),
  numericFunction(
    'FV',
    3,
    [undefined, undefined, undefined, 0, 0],
    ([r = 0, nper = 0, p = 0, v = 0, t = 0]) => fv(r, nper, p, v, t),
  ),
  numericFunction(
    'PV',
    3,
    [undefined, undefined, undefined, 0, 0],
    ([r = 0, nper = 0, p = 0, f = 0, t = 0]) => (r === -1 ? DIV0 : pv(r, nper, p, f, t)),
  ),
  numericFunction(
    'NPER',
    3,
    [undefined, undefined, undefined, 0, 0],
    ([r = 0, payment = 0, p = 0, f = 0, type = 0]) => {
      if (r === 0) return payment === 0 ? NUM : -(p + f) / payment;
      const t = due(type);
      const num = payment * (1 + r * t) - f * r;
      const den = p * r + payment * (1 + r * t);
      if (den === 0) return DIV0;
      const ratio = num / den;
      if (ratio <= 0 || r <= -1) return NUM;
      return Math.log(ratio) / Math.log(1 + r);
    },
  ),
  numericFunction(
    'IPMT',
    4,
    [undefined, undefined, undefined, undefined, 0, 0],
    ([r = 0, per = 0, nper = 0, p = 0, f = 0, t = 0]) =>
      per < 1 || per > nper ? NUM : ipmt(r, per, nper, p, f, t),
  ),
  numericFunction(
    'PPMT',
    4,
    [undefined, undefined, undefined, undefined, 0, 0],
    ([r = 0, per = 0, nper = 0, p = 0, f = 0, t = 0]) =>
      per < 1 || per > nper ? NUM : pmt(r, nper, p, f, t) - ipmt(r, per, nper, p, f, t),
  ),
  numericFunction(
    'ISPMT',
    4,
    [undefined, undefined, undefined, undefined],
    ([r = 0, per = 0, nper = 0, p = 0]) => (nper === 0 ? DIV0 : p * r * (per / nper - 1)),
  ),
  numericFunction(
    'RATE',
    3,
    [undefined, undefined, undefined, 0, 0, 0.1],
    ([nper = 0, payment = 0, p = 0, f = 0, t = 0, guess = 0.1]) =>
      rate(nper, payment, p, f, t, guess),
  ),
  numericFunction('EFFECT', 2, [undefined, undefined], ([nominal = 0, nperyArg = 0]) => {
    const npery = Math.trunc(nperyArg);
    if (nominal <= 0 || npery < 1) return NUM;
    return (1 + nominal / npery) ** npery - 1;
  }),
  numericFunction('NOMINAL', 2, [undefined, undefined], ([effect = 0, nperyArg = 0]) => {
    const npery = Math.trunc(nperyArg);
    if (effect <= 0 || npery < 1) return NUM;
    return npery * ((1 + effect) ** (1 / npery) - 1);
  }),
  numericFunction(
    'CUMIPMT',
    6,
    [undefined, undefined, undefined, undefined, undefined, undefined],
    (n) => cumulative(n, false),
  ),
  numericFunction(
    'CUMPRINC',
    6,
    [undefined, undefined, undefined, undefined, undefined, undefined],
    (n) => cumulative(n, true),
  ),
  numericFunction('DOLLARDE', 2, [undefined, undefined], (n) => dollar(n, true)),
  numericFunction('DOLLARFR', 2, [undefined, undefined], (n) => dollar(n, false)),
  numericFunction('RRI', 3, [undefined, undefined, undefined], ([nper = 0, p = 0, f = 0]) => {
    if (nper <= 0 || p === 0) return NUM;
    const result = (f / p) ** (1 / nper) - 1;
    return Number.isNaN(result) ? NUM : result;
  }),
  numericFunction('PDURATION', 3, [undefined, undefined, undefined], ([r = 0, p = 0, f = 0]) =>
    r <= 0 || p <= 0 || f <= 0 ? NUM : (Math.log(f) - Math.log(p)) / Math.log(1 + r),
  ),
  {
    name: 'FVSCHEDULE',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'any'],
    call: ([principalArg, schedule], ctx) => {
      const principal = numberArg(principalArg);
      if (isCellError(principal)) return principal;
      const matrix = ctx.matrix((schedule ?? null) as Value);
      if (isCellError(matrix)) return matrix;
      let total = principal;
      for (let r = 0; r < matrix.rows; r++)
        for (let c = 0; c < matrix.cols; c++) {
          const value = matrix.get(r, c);
          if (isCellError(value)) return value;
          if (value === null) continue;
          if (typeof value !== 'number') return VALUE;
          total *= 1 + value;
        }
      return checkNumber(total);
    },
  },
  {
    name: 'NPV',
    minArgs: 2,
    maxArgs: 255,
    args: ['value', 'any'],
    call: ([rateArg, ...values], ctx) => {
      const r = numberArg(rateArg);
      if (isCellError(r)) return r;
      if (r === -1) return DIV0;
      const flows = cashFlows(values, ctx);
      if (isCellError(flows)) return flows;
      return checkNumber(npvOf(r, flows));
    },
  },
  {
    name: 'IRR',
    minArgs: 1,
    maxArgs: 2,
    args: ['any', 'value'],
    call: ([values, guessArg], ctx) => {
      const guess = optionalNumberArg(guessArg, 0.1);
      if (isCellError(guess)) return guess;
      const flows = cashFlows([values ?? null], ctx);
      if (isCellError(flows)) return flows;
      return irr(flows, guess);
    },
  },
  {
    name: 'MIRR',
    minArgs: 3,
    maxArgs: 3,
    args: ['any', 'value', 'value'],
    call: ([values, financeArg, reinvestArg], ctx) => {
      const financeRate = numberArg(financeArg);
      if (isCellError(financeRate)) return financeRate;
      const reinvestRate = numberArg(reinvestArg);
      if (isCellError(reinvestRate)) return reinvestRate;
      const flows = cashFlows([values ?? null], ctx);
      if (isCellError(flows)) return flows;
      const n = flows.length;
      if (!hasBothSigns(flows)) return DIV0;
      if (financeRate === -1 || reinvestRate === -1) return DIV0;
      const positive = npvOf(
        reinvestRate,
        flows.map((v) => Math.max(v, 0)),
      );
      const negative = npvOf(
        financeRate,
        flows.map((v) => Math.min(v, 0)),
      );
      const result =
        ((-positive * (1 + reinvestRate) ** n) / (negative * (1 + financeRate))) ** (1 / (n - 1)) -
        1;
      return checkNumber(result);
    },
  },
  {
    name: 'XNPV',
    minArgs: 3,
    maxArgs: 3,
    args: ['value', 'any', 'any'],
    call: ([rateArg, valuesArg, datesArg], ctx) => {
      const r = numberArg(rateArg);
      if (isCellError(r)) return r;
      if (r <= -1) return NUM;
      const flows = datedFlows(valuesArg, datesArg, ctx);
      if (isCellError(flows)) return flows;
      return checkNumber(xnpvOf(r, flows.values, flows.years));
    },
  },
  {
    name: 'XIRR',
    minArgs: 2,
    maxArgs: 3,
    args: ['any', 'any', 'value'],
    call: ([valuesArg, datesArg, guessArg], ctx) => {
      const guess = optionalNumberArg(guessArg, 0.1);
      if (isCellError(guess)) return guess;
      const flows = datedFlows(valuesArg, datesArg, ctx);
      if (isCellError(flows)) return flows;
      const { values, years } = flows;
      if (!hasBothSigns(values)) return NUM;
      return newton(
        (r) => xnpvOf(r, values, years),
        (r) =>
          values.reduce(
            (sum, v, i) => sum - ((years[i] ?? 0) * v) / (1 + r) ** ((years[i] ?? 0) + 1),
            0,
          ),
        guess,
      );
    },
  },
]);
