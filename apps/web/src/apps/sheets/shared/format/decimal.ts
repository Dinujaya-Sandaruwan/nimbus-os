/**
 * Numbers as decimal digit strings, rounded the way Excel shows them.
 *
 * Excel keeps 15 significant digits and rounds half away from zero on the
 * decimal digits, not on the binary double: 1.005 shows as 1.01 with two
 * decimals although the double is 1.00499999999999989... Rounding a digit
 * string taken at 15 significant digits gets the same answer.
 */

/**
 * A non-negative number as `0.digits × 10^point`: `point` is the count of
 * digits before the decimal point (negative for leading zeros after it).
 * `digits` has no leading or trailing zeros and is empty for zero.
 */
export interface Decimal {
  readonly digits: string;
  readonly point: number;
}

export const ZERO: Decimal = { digits: '', point: 0 };

/** The absolute value of `value` to 15 significant digits, as Excel stores it. */
export function toDecimal(value: number): Decimal {
  const abs = Math.abs(value);
  if (abs === 0 || !Number.isFinite(abs)) return ZERO;
  const [mantissa = '', exponent = '0'] = abs.toExponential(14).split('e');
  return trim(mantissa.replace('.', ''), Number(exponent) + 1);
}

function trim(digits: string, point: number): Decimal {
  const lead = digits.length - digits.replace(/^0+/, '').length;
  const body = digits.slice(lead).replace(/0+$/, '');
  return body ? { digits: body, point: point - lead } : ZERO;
}

/** Multiplies by a power of ten, exactly. */
export function shift(dec: Decimal, places: number): Decimal {
  return dec.digits ? { digits: dec.digits, point: dec.point + places } : ZERO;
}

/**
 * Rounds half away from zero to `decimals` places after the point (negative
 * rounds to tens, hundreds, ...).
 */
export function roundDecimal(dec: Decimal, decimals: number): Decimal {
  const keep = dec.point + decimals;
  if (keep >= dec.digits.length) return dec;
  if (keep < 0) return ZERO;
  const head = dec.digits.slice(0, keep);
  if ((dec.digits[keep] ?? '0') < '5') return trim(head, dec.point);
  // Add one at the last kept digit, carrying through nines.
  const chars = head.split('');
  let at = chars.length - 1;
  while (at >= 0 && chars[at] === '9') chars[at--] = '0';
  if (at < 0) return trim('1' + chars.join(''), dec.point + 1);
  chars[at] = String(Number(chars[at]) + 1);
  return trim(chars.join(''), dec.point);
}

/** Rounds to `count` significant digits. */
export function roundSignificant(dec: Decimal, count: number): Decimal {
  return roundDecimal(dec, count - dec.point);
}

/** The digits before the point, without leading zeros ('' when below 1). */
export function integerDigits(dec: Decimal): string {
  if (dec.point <= 0) return '';
  return dec.digits.slice(0, dec.point).padEnd(dec.point, '0');
}

/** The first `count` digits after the point, padded with zeros. */
export function fractionDigits(dec: Decimal, count: number): string {
  const after = dec.point >= 0 ? dec.digits.slice(dec.point) : '0'.repeat(-dec.point) + dec.digits;
  return after.slice(0, count).padEnd(count, '0');
}

export function isZero(dec: Decimal): boolean {
  return dec.digits === '';
}

/** The decimal as a JavaScript number. */
export function toNumber(dec: Decimal): number {
  return dec.digits ? Number(`0.${dec.digits}e${dec.point}`) : 0;
}
