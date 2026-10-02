import type { DateSystem } from '../../format/dates';
import { isCellError, type CellError } from '../../model/values';

import {
  addMonths,
  bondDate,
  compareDates,
  couponDays,
  daysBetween,
  basisYearDays,
  readBasis,
  readDate,
  readFrequency,
  serialOf,
  systemOf,
  yearFrac,
  type Basis,
  type BondDate,
  type Frequency,
} from './dayCount';
import { NUM, numericFunction } from './financeArgs';
import { registerFunctions, type CallContext } from './registry';

/**
 * Financial functions for bonds and other securities: coupon dates and
 * days, prices and yields of coupon bonds, discounted securities and
 * those paying interest at maturity, Treasury bills, accrued interest and
 * duration. Dates are serial numbers, truncated to whole days.
 */

/** A security's settlement and maturity, checked: #NUM! unless settlement comes first. */
interface Term {
  settlement: number;
  maturity: number;
  system: DateSystem;
}

function readTerm(settlementArg: number, maturityArg: number, ctx: CallContext): Term | CellError {
  const system = systemOf(ctx.date1904);
  const settlement = readDate(settlementArg, system);
  if (isCellError(settlement)) return settlement;
  const maturity = readDate(maturityArg, system);
  if (isCellError(maturity)) return maturity;
  return settlement < maturity ? { settlement, maturity, system } : NUM;
}

/** A coupon bond's term with its frequency and basis, as the COUP* functions take them. */
interface CouponTerm extends Term {
  frequency: Frequency;
  basis: Basis;
}

function readCouponTerm(
  settlementArg: number,
  maturityArg: number,
  frequencyArg: number,
  basisArg: number,
  ctx: CallContext,
): CouponTerm | CellError {
  const frequency = readFrequency(frequencyArg);
  if (isCellError(frequency)) return frequency;
  const basis = readBasis(basisArg);
  if (isCellError(basis)) return basis;
  const term = readTerm(settlementArg, maturityArg, ctx);
  return isCellError(term) ? term : { ...term, frequency, basis };
}

function coupons(term: CouponTerm) {
  return couponDays(term.settlement, term.maturity, term.frequency, term.basis, term.system);
}

/** A term and basis for the functions without coupons. */
function readBasisTerm(
  settlementArg: number,
  maturityArg: number,
  basisArg: number,
  ctx: CallContext,
): (Term & { basis: Basis }) | CellError {
  const basis = readBasis(basisArg);
  if (isCellError(basis)) return basis;
  const term = readTerm(settlementArg, maturityArg, ctx);
  return isCellError(term) ? term : { ...term, basis };
}

/** The fraction of a year from settlement to maturity. */
function termYears(term: Term & { basis: Basis }): number {
  return yearFrac(term.settlement, term.maturity, term.basis, term.system);
}

/**
 * The price per 100 face value of a coupon bond at yield `yld`: the
 * coupons and redemption discounted from their dates, less the interest
 * accrued since the last coupon.
 */
function bondPrice(term: CouponTerm, rate: number, yld: number, redemption: number): number {
  const { frequency } = term;
  const { days, daysBefore, daysAfter, period } = coupons(term);
  const n = period.count;
  const toNext = daysAfter / days;
  const coupon = (100 * rate) / frequency;
  const discount = 1 + yld / frequency;
  let price = redemption / discount ** (n - 1 + toNext);
  for (let k = 0; k < n; k++) price += coupon / discount ** (k + toNext);
  return price - (coupon * daysBefore) / days;
}

/**
 * The yield at which `priceAt` gives `price`, by bisection: prices fall
 * as yields rise, so the answer is bracketed and halved down. #NUM! when
 * no yield above -frequency gives the price.
 */
function solveYield(
  priceAt: (yld: number) => number,
  price: number,
  floor: number,
): number | CellError {
  let lo = 0;
  let hi = 1;
  for (let i = 0; priceAt(lo) < price; i++) {
    if (i > 100) return NUM;
    lo = (lo + floor) / 2;
  }
  for (let i = 0; priceAt(hi) > price; i++) {
    if (i > 60) return NUM;
    lo = hi;
    hi *= 2;
  }
  for (let i = 0; i < 200 && hi - lo > 1e-15 * Math.max(1, Math.abs(hi)); i++) {
    const mid = (lo + hi) / 2;
    if (priceAt(mid) > price) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function bondYield(
  term: CouponTerm,
  rate: number,
  price: number,
  redemption: number,
): number | CellError {
  const { frequency } = term;
  const { days, daysBefore, daysAfter, period } = coupons(term);
  if (period.count <= 1) {
    // One coupon left: simple interest on what the buyer pays.
    const paid = price / 100 + ((daysBefore / days) * rate) / frequency;
    const received = redemption / 100 + rate / frequency;
    return ((received - paid) / paid) * ((frequency * days) / daysAfter);
  }
  return solveYield((yld) => bondPrice(term, rate, yld, redemption), price, -frequency);
}

/** Macaulay duration in years of a bond with `coupon` and yield `yld`. */
function duration(term: CouponTerm, coupon: number, yld: number): number {
  const { frequency } = term;
  const { days, daysAfter, period } = coupons(term);
  const n = period.count;
  const cash = (100 * coupon) / frequency;
  const discount = 1 + yld / frequency;
  let weighted = 0;
  let total = 0;
  for (let k = 1; k <= n; k++) {
    const t = k - 1 + daysAfter / days;
    const value = (cash + (k === n ? 100 : 0)) / discount ** t;
    weighted += t * value;
    total += value;
  }
  return weighted / total / frequency;
}

/**
 * ACCRINT: interest accrued from `start` to settlement, summed over the
 * quasi-coupon periods counted from the first interest date, each as a
 * share of its normal length, as Excel's formula does.
 */
function accruedInterest(
  issue: number,
  firstInterest: number,
  settlement: number,
  frequency: Frequency,
  basis: Basis,
  fromIssue: boolean,
  system: DateSystem,
): number {
  const step = 12 / frequency;
  const first = bondDate(firstInterest, system);
  const couponAt = (k: number): BondDate => addMonths(first, k * step);
  const settle = bondDate(settlement, system);
  let start = bondDate(issue, system);
  if (!fromIssue && settlement > firstInterest) {
    // From the last coupon date on or before settlement.
    let k = Math.floor(((settle.year - first.year) * 12 + settle.month - first.month) / step);
    while (compareDates(couponAt(k), settle, basis) > 0) k--;
    while (compareDates(couponAt(k + 1), settle, basis) <= 0) k++;
    start = couponAt(k);
  }
  let k = Math.floor(((start.year - first.year) * 12 + start.month - first.month) / step);
  while (compareDates(couponAt(k), start, basis) > 0) k--;
  while (compareDates(couponAt(k + 1), start, basis) <= 0) k++;
  let total = 0;
  for (; compareDates(couponAt(k), settle, basis) < 0; k++) {
    const begin = couponAt(k);
    const end = couponAt(k + 1);
    const from = compareDates(start, begin, basis) > 0 ? start : begin;
    const to = compareDates(settle, end, basis) < 0 ? settle : end;
    const normal =
      basis === 1 ? daysBetween(begin, end, basis, system) : basisYearDays(basis) / frequency;
    total += daysBetween(from, to, basis, system) / normal;
  }
  return total;
}

/** A Treasury bill's days to maturity; #NUM! past a year. */
function billDays(
  settlementArg: number,
  maturityArg: number,
  ctx: CallContext,
): number | CellError {
  const term = readTerm(settlementArg, maturityArg, ctx);
  if (isCellError(term)) return term;
  const yearOn = serialOf(addMonths(bondDate(term.settlement, term.system), 12), term.system);
  if (term.maturity > yearOn) return NUM;
  return term.maturity - term.settlement;
}

const COUPON_DEFAULTS = [undefined, undefined, undefined, 0];

registerFunctions([
  numericFunction('COUPDAYBS', 3, COUPON_DEFAULTS, ([s = 0, m = 0, f = 0, b = 0], ctx) => {
    const term = readCouponTerm(s, m, f, b, ctx);
    return isCellError(term) ? term : coupons(term).daysBefore;
  }),
  numericFunction('COUPDAYS', 3, COUPON_DEFAULTS, ([s = 0, m = 0, f = 0, b = 0], ctx) => {
    const term = readCouponTerm(s, m, f, b, ctx);
    return isCellError(term) ? term : coupons(term).days;
  }),
  numericFunction('COUPDAYSNC', 3, COUPON_DEFAULTS, ([s = 0, m = 0, f = 0, b = 0], ctx) => {
    const term = readCouponTerm(s, m, f, b, ctx);
    return isCellError(term) ? term : coupons(term).daysAfter;
  }),
  numericFunction('COUPNCD', 3, COUPON_DEFAULTS, ([s = 0, m = 0, f = 0, b = 0], ctx) => {
    const term = readCouponTerm(s, m, f, b, ctx);
    return isCellError(term) ? term : serialOf(coupons(term).period.next, term.system);
  }),
  numericFunction('COUPPCD', 3, COUPON_DEFAULTS, ([s = 0, m = 0, f = 0, b = 0], ctx) => {
    const term = readCouponTerm(s, m, f, b, ctx);
    return isCellError(term) ? term : serialOf(coupons(term).period.previous, term.system);
  }),
  numericFunction('COUPNUM', 3, COUPON_DEFAULTS, ([s = 0, m = 0, f = 0, b = 0], ctx) => {
    const term = readCouponTerm(s, m, f, b, ctx);
    return isCellError(term) ? term : coupons(term).period.count;
  }),
  numericFunction(
    'PRICE',
    6,
    [undefined, undefined, undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, rate = 0, yld = 0, redemption = 0, f = 0, b = 0], ctx) => {
      const term = readCouponTerm(s, m, f, b, ctx);
      if (isCellError(term)) return term;
      if (rate < 0 || yld < 0 || redemption <= 0) return NUM;
      return bondPrice(term, rate, yld, redemption);
    },
  ),
  numericFunction(
    'YIELD',
    6,
    [undefined, undefined, undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, rate = 0, price = 0, redemption = 0, f = 0, b = 0], ctx) => {
      const term = readCouponTerm(s, m, f, b, ctx);
      if (isCellError(term)) return term;
      if (rate < 0 || price <= 0 || redemption <= 0) return NUM;
      return bondYield(term, rate, price, redemption);
    },
  ),
  numericFunction(
    'DURATION',
    5,
    [undefined, undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, coupon = 0, yld = 0, f = 0, b = 0], ctx) => {
      const term = readCouponTerm(s, m, f, b, ctx);
      if (isCellError(term)) return term;
      if (coupon < 0 || yld < 0) return NUM;
      return duration(term, coupon, yld);
    },
  ),
  numericFunction(
    'MDURATION',
    5,
    [undefined, undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, coupon = 0, yld = 0, f = 0, b = 0], ctx) => {
      const term = readCouponTerm(s, m, f, b, ctx);
      if (isCellError(term)) return term;
      if (coupon < 0 || yld < 0) return NUM;
      return duration(term, coupon, yld) / (1 + yld / term.frequency);
    },
  ),
  numericFunction(
    'ACCRINT',
    6,
    [undefined, undefined, undefined, undefined, 1000, undefined, 0, 1],
    ([issueArg = 0, firstArg = 0, s = 0, rate = 0, par = 0, f = 0, b = 0, method = 1], ctx) => {
      const frequency = readFrequency(f);
      if (isCellError(frequency)) return frequency;
      const basis = readBasis(b);
      if (isCellError(basis)) return basis;
      const system = systemOf(ctx.date1904);
      const issue = readDate(issueArg, system);
      if (isCellError(issue)) return issue;
      const first = readDate(firstArg, system);
      if (isCellError(first)) return first;
      const settlement = readDate(s, system);
      if (isCellError(settlement)) return settlement;
      if (rate <= 0 || par <= 0 || issue >= settlement) return NUM;
      const periods = accruedInterest(
        issue,
        first,
        settlement,
        frequency,
        basis,
        method !== 0,
        system,
      );
      return ((par * rate) / frequency) * periods;
    },
  ),
  numericFunction(
    'ACCRINTM',
    3,
    [undefined, undefined, undefined, 1000, 0],
    ([issueArg = 0, s = 0, rate = 0, par = 0, b = 0], ctx) => {
      const term = readBasisTerm(issueArg, s, b, ctx);
      if (isCellError(term)) return term;
      if (rate <= 0 || par <= 0) return NUM;
      return par * rate * termYears(term);
    },
  ),
  numericFunction(
    'DISC',
    4,
    [undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, price = 0, redemption = 0, b = 0], ctx) => {
      const term = readBasisTerm(s, m, b, ctx);
      if (isCellError(term)) return term;
      if (price <= 0 || redemption <= 0) return NUM;
      return (redemption - price) / redemption / termYears(term);
    },
  ),
  numericFunction(
    'INTRATE',
    4,
    [undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, investment = 0, redemption = 0, b = 0], ctx) => {
      const term = readBasisTerm(s, m, b, ctx);
      if (isCellError(term)) return term;
      if (investment <= 0 || redemption <= 0) return NUM;
      return (redemption - investment) / investment / termYears(term);
    },
  ),
  numericFunction(
    'RECEIVED',
    4,
    [undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, investment = 0, discount = 0, b = 0], ctx) => {
      const term = readBasisTerm(s, m, b, ctx);
      if (isCellError(term)) return term;
      if (investment <= 0 || discount <= 0) return NUM;
      const share = 1 - discount * termYears(term);
      return share <= 0 ? NUM : investment / share;
    },
  ),
  numericFunction(
    'PRICEDISC',
    4,
    [undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, discount = 0, redemption = 0, b = 0], ctx) => {
      const term = readBasisTerm(s, m, b, ctx);
      if (isCellError(term)) return term;
      if (discount <= 0 || redemption <= 0) return NUM;
      return redemption * (1 - discount * termYears(term));
    },
  ),
  numericFunction(
    'YIELDDISC',
    4,
    [undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, price = 0, redemption = 0, b = 0], ctx) => {
      const term = readBasisTerm(s, m, b, ctx);
      if (isCellError(term)) return term;
      if (price <= 0 || redemption <= 0) return NUM;
      return (redemption / price - 1) / termYears(term);
    },
  ),
  numericFunction(
    'PRICEMAT',
    5,
    [undefined, undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, issueArg = 0, rate = 0, yld = 0, b = 0], ctx) => {
      const term = readBasisTerm(s, m, b, ctx);
      if (isCellError(term)) return term;
      const issue = readDate(issueArg, term.system);
      if (isCellError(issue)) return issue;
      if (rate < 0 || yld < 0) return NUM;
      const { basis, system, settlement, maturity } = term;
      const issueToMaturity = yearFrac(issue, maturity, basis, system);
      const issueToSettlement = yearFrac(issue, settlement, basis, system);
      return (
        100 *
        ((1 + issueToMaturity * rate) / (1 + termYears(term) * yld) - issueToSettlement * rate)
      );
    },
  ),
  numericFunction(
    'YIELDMAT',
    5,
    [undefined, undefined, undefined, undefined, undefined, 0],
    ([s = 0, m = 0, issueArg = 0, rate = 0, price = 0, b = 0], ctx) => {
      const term = readBasisTerm(s, m, b, ctx);
      if (isCellError(term)) return term;
      const issue = readDate(issueArg, term.system);
      if (isCellError(issue)) return issue;
      if (rate < 0 || price <= 0) return NUM;
      const { basis, system, settlement, maturity } = term;
      const issueToMaturity = yearFrac(issue, maturity, basis, system);
      const issueToSettlement = yearFrac(issue, settlement, basis, system);
      return (
        ((1 + issueToMaturity * rate) / (price / 100 + issueToSettlement * rate) - 1) /
        termYears(term)
      );
    },
  ),
  numericFunction(
    'TBILLPRICE',
    3,
    [undefined, undefined, undefined],
    ([s = 0, m = 0, discount = 0], ctx) => {
      const days = billDays(s, m, ctx);
      if (isCellError(days)) return days;
      if (discount <= 0) return NUM;
      const price = 100 * (1 - (discount * days) / 360);
      return price <= 0 ? NUM : price;
    },
  ),
  numericFunction(
    'TBILLYIELD',
    3,
    [undefined, undefined, undefined],
    ([s = 0, m = 0, price = 0], ctx) => {
      const days = billDays(s, m, ctx);
      if (isCellError(days)) return days;
      if (price <= 0) return NUM;
      return ((100 - price) / price) * (360 / days);
    },
  ),
  numericFunction(
    'TBILLEQ',
    3,
    [undefined, undefined, undefined],
    ([s = 0, m = 0, discount = 0], ctx) => {
      const days = billDays(s, m, ctx);
      if (isCellError(days)) return days;
      if (discount <= 0) return NUM;
      if (days <= 182) return (365 * discount) / (360 - discount * days);
      // Over half a year, the bond-equivalent yield allows for a coupon at six months.
      const price = 100 * (1 - (discount * days) / 360);
      if (price <= 0) return NUM;
      const years = days / 365;
      const root = years * years - (2 * years - 1) * (1 - 100 / price);
      return root < 0 ? NUM : (-years + Math.sqrt(root)) / (years - 0.5);
    },
  ),
]);
