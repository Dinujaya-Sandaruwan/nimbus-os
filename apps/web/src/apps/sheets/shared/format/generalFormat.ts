import {
  type Decimal,
  fractionDigits,
  integerDigits,
  isZero,
  roundDecimal,
  roundSignificant,
  toDecimal,
} from './decimal';

/**
 * Characters General has in a cell of Excel's standard width, and in TEXT():
 * 123456789012 needs twelve, so it shows as 1.23457E+11.
 */
export const GENERAL_WIDTH = 11;

/**
 * A number in Excel's General format, fitted into `width` characters (the
 * minus sign included). Without a width it gets General's usual eleven
 * characters plus room for a minus sign, as TEXT() and a standard-width
 * column show it.
 *
 * General shows up to 15 significant digits, dropping decimals until the
 * number fits; numbers whose integer part doesn't fit, and numbers below
 * 0.0001, switch to scientific notation (1.23457E+11, 1E-07). Returns
 * undefined when not even the scientific form fits, where Excel fills the
 * cell with #.
 */
export function formatGeneral(value: number, width?: number): string | undefined {
  if (!Number.isFinite(value)) return undefined;
  const sign = value < 0 ? '-' : '';
  const room = (width ?? GENERAL_WIDTH + sign.length) - sign.length;
  const dec = toDecimal(value);
  if (isZero(dec)) return room >= 1 ? '0' : undefined;
  // Excel switches to scientific below 0.0001 however wide the column.
  const plain = dec.point >= -3 ? fixedGeneral(dec, room) : undefined;
  const text = plain ?? scientificGeneral(dec, room);
  return text === undefined ? undefined : sign + text;
}

function fixedGeneral(dec: Decimal, room: number): string | undefined {
  const intLength = Math.max(dec.point, 1);
  if (intLength > room) return undefined;
  // One character goes to the point when there are decimals to show.
  const rounded = roundDecimal(dec, Math.max(room - intLength - 1, 0));
  if (isZero(rounded)) return undefined;
  const int = integerDigits(rounded) || '0';
  if (int.length > room) return undefined;
  const decimals = Math.max(rounded.digits.length - rounded.point, 0);
  return decimals ? `${int}.${fractionDigits(rounded, decimals)}` : int;
}

function scientificGeneral(dec: Decimal, room: number): string | undefined {
  for (let decimals = 14; decimals >= 0; decimals--) {
    const rounded = roundSignificant(dec, decimals + 1);
    const exponent = rounded.point - 1;
    const digits = rounded.digits;
    const mantissa = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
    const power = String(Math.abs(exponent)).padStart(2, '0');
    const text = `${mantissa}E${exponent < 0 ? '-' : '+'}${power}`;
    if (text.length <= room) return text;
  }
  return undefined;
}

/** What Excel shows when a number doesn't fit: the cell's width in #. */
export function overflowText(width: number): string {
  return '#'.repeat(Math.max(Math.floor(width), 1));
}
