import {
  type Decimal,
  fractionDigits,
  integerDigits,
  isZero,
  roundDecimal,
  shift,
  toDecimal,
  toNumber,
} from './decimal';
import type { DigitRole, FormatSection, FormatToken } from './formatCode';
import type { TextBuilder } from './formattedText';

type Digit = FormatToken & { kind: 'digit' };

/** What each kind of placeholder shows for one number. */
interface NumberParts {
  int: string;
  dec: string;
  exp: string;
  expNegative: boolean;
  num: string;
  den: string;
  /** A whole number in a fraction format: the fraction shows as spaces. */
  blankFraction: boolean;
}

const EMPTY_PARTS: NumberParts = {
  int: '',
  dec: '',
  exp: '',
  expNegative: false,
  num: '',
  den: '',
  blankFraction: false,
};

function slots(section: FormatSection, role: DigitRole): Digit[] {
  return section.tokens.filter(
    (token): token is Digit => token.kind === 'digit' && token.role === role,
  );
}

/** A placeholder with no digit to show: 0 shows 0, ? a space, # nothing. */
function padFor(char: string | undefined): string {
  return char === '0' ? '0' : char === '?' ? ' ' : '';
}

function fixedParts(section: FormatSection, dec: Decimal): NumberParts {
  const decimals = slots(section, 'dec').length;
  const rounded = roundDecimal(dec, decimals);
  return { ...EMPTY_PARTS, int: integerDigits(rounded), dec: fractionDigits(rounded, decimals) };
}

function scientificParts(section: FormatSection, dec: Decimal): NumberParts {
  const ints = slots(section, 'int');
  const decimals = slots(section, 'dec').length;
  const width = Math.max(ints.length, 1);
  // ##0.0E+0 keeps the exponent a multiple of three (engineering notation);
  // 00.0E+00 keeps two digits before the point.
  const engineering = width > 1 && ints.some((slot) => slot.char === '#');
  let exponent = 0;
  let mantissa = dec;
  if (!isZero(dec)) {
    const natural = dec.point - 1;
    exponent = engineering ? Math.floor(natural / width) * width : natural - width + 1;
    mantissa = roundDecimal(shift(dec, -exponent), decimals);
    if (integerDigits(mantissa).length > width) {
      exponent += engineering ? width : 1;
      mantissa = roundDecimal(shift(dec, -exponent), decimals);
    }
  }
  return {
    ...EMPTY_PARTS,
    int: integerDigits(mantissa),
    dec: fractionDigits(mantissa, decimals),
    exp: exponent === 0 ? '' : String(Math.abs(exponent)),
    expNegative: exponent < 0,
  };
}

/**
 * The fraction nearest `value` with a denominator up to `maxDenominator`
 * (continued fractions, with the semiconvergent check), preferring the
 * smaller denominator on a tie.
 */
export function bestFraction(value: number, maxDenominator: number): [number, number] {
  let [p0, q0, p1, q1] = [0, 1, 1, 0];
  let x = value;
  for (let step = 0; step < 64; step++) {
    const a = Math.floor(x);
    const q2 = a * q1 + q0;
    if (q2 > maxDenominator) {
      const k = Math.floor((maxDenominator - q0) / q1);
      const [pk, qk] = [p0 + k * p1, q0 + k * q1];
      return Math.abs(value - pk / qk) < Math.abs(value - p1 / q1) ? [pk, qk] : [p1, q1];
    }
    [p0, q0, p1, q1] = [p1, q1, a * p1 + p0, q2];
    const rest = x - a;
    if (rest < 1e-12 || Math.abs(value - p1 / q1) < 1e-15) break;
    x = 1 / rest;
  }
  return [p1, q1];
}

function fractionParts(section: FormatSection, dec: Decimal): NumberParts {
  const value = toNumber(dec);
  const hasInt = slots(section, 'int').length > 0;
  const fixed = section.tokens.find((token) => token.kind === 'denominator');
  let whole = hasInt ? Math.floor(value) : 0;
  const rest = value - whole;
  let num: number;
  let den: number;
  if (fixed) {
    den = fixed.value;
    num = Number(integerDigits(roundDecimal(toDecimal(rest * den), 0)) || '0');
  } else {
    const places = Math.min(slots(section, 'den').length, 7);
    [num, den] = bestFraction(rest, 10 ** places - 1);
  }
  if (hasInt && num >= den) {
    whole += Math.floor(num / den);
    num %= den;
  }
  const blankFraction = hasInt && num === 0;
  return {
    ...EMPTY_PARTS,
    // Zero shows as 0 even through #, so the cell isn't blank.
    int: whole > 0 ? String(whole) : blankFraction ? '0' : '',
    num: String(num),
    den: String(den),
    blankFraction,
  };
}

/** Digits laid right to left into placeholders, the leftmost taking any extra. */
function rightAligned(digits: string, places: Digit[], group: boolean): string[] {
  if (places.length === 0) return [];
  const out = places.map(() => '');
  const total = Math.max(digits.length, places.length);
  for (let p = total - 1; p >= 0; p--) {
    const slot = Math.max(places.length - 1 - p, 0);
    const char =
      p < digits.length ? digits.charAt(digits.length - 1 - p) : padFor(places[slot]?.char);
    let piece = char;
    if (group && p > 0 && p % 3 === 0 && char) piece += char === ' ' ? ' ' : ',';
    out[slot] = (out[slot] ?? '') + piece;
  }
  return out;
}

/** Digits laid left to right into placeholders; trailing zeros are optional. */
function decimalPlaces(digits: string, places: Digit[]): string[] {
  const lastNonZero = digits.replace(/0+$/, '').length - 1;
  return places.map((slot, j) => (j <= lastNonZero ? digits.charAt(j) : padFor(slot.char)));
}

function denominatorPlaces(digits: string, places: Digit[]): string[] {
  if (places.length === 0) return [];
  const out = places.map((slot) => padFor(slot.char));
  // Left-aligned, so the slashes of a column of fractions line up.
  for (let j = 0; j < digits.length; j++) {
    const slot = Math.min(j, places.length - 1);
    out[slot] = j < places.length ? digits.charAt(j) : `${out[slot] ?? ''}${digits.charAt(j)}`;
  }
  return out;
}

/** Writes a number through a number section; `value` carries the sign to show. */
export function renderNumber(section: FormatSection, value: number, out: TextBuilder): void {
  const dec = shift(toDecimal(value), 2 * section.percent - 3 * section.scale);
  const parts = section.exponent
    ? scientificParts(section, dec)
    : section.fraction
      ? fractionParts(section, dec)
      : fixedParts(section, dec);
  if (value < 0) out.add('-');

  const ints = slots(section, 'int');
  const intText = rightAligned(parts.int, ints, section.grouping);
  const decText = decimalPlaces(parts.dec, slots(section, 'dec'));
  const expText = rightAligned(parts.exp, slots(section, 'exp'), false);
  const numText = rightAligned(parts.num, slots(section, 'num'), false);
  const denText = denominatorPlaces(parts.den, slots(section, 'den'));
  const index: Record<DigitRole, number> = { int: 0, dec: 0, exp: 0, num: 0, den: 0 };
  const texts: Record<DigitRole, string[]> = {
    int: intText,
    dec: decText,
    exp: expText,
    num: numText,
    den: denText,
  };

  for (const token of section.tokens) {
    switch (token.kind) {
      case 'digit': {
        const text = texts[token.role][index[token.role]++] ?? '';
        const blank = parts.blankFraction && (token.role === 'num' || token.role === 'den');
        out.add(blank ? ' ' : text);
        break;
      }
      case 'point':
        // A format with no integer placeholders (.00) still shows the integer.
        if (ints.length === 0) out.add(parts.int);
        out.add('.');
        break;
      case 'percent':
        out.add('%');
        break;
      case 'exponent':
        out.add(token.letter + (parts.expNegative ? '-' : token.plus ? '+' : ''));
        break;
      case 'slash':
        out.add(parts.blankFraction ? ' ' : '/');
        break;
      case 'denominator':
        out.add(parts.blankFraction ? ' '.repeat(token.text.length) : token.text);
        break;
      case 'literal':
        out.add(token.text);
        break;
      case 'pad':
        out.pad(token.char);
        break;
      case 'fill':
        out.repeat(token.char);
        break;
      default:
        break;
    }
  }
}
