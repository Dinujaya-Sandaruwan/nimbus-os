import { isCellError, type CellError } from '../../model/values';
import { toText } from '../coerce';

import { integerArg, optionalIntegerArg, scalarArg } from './args';
import { NUM, VALUE } from './numberFunctions';
import { registerFunctions } from './registry';

/** Math & Trig: Roman numerals and numbers written in other bases. */

const ROMAN_CHARS = ['M', 'D', 'C', 'L', 'X', 'V', 'I'] as const;
const ROMAN_VALUES = [1000, 500, 100, 50, 10, 5, 1] as const;

/**
 * `n` (0 to 3999) in Roman numerals. Form 0 is classic (499 is CDXCIX);
 * forms 1 to 4 let ever more distant symbols subtract, down to ID, the
 * same walk Excel and LibreOffice make.
 */
export function toRoman(n: number, form: number): string {
  let out = '';
  let rest = n;
  const at = (i: number) => ROMAN_VALUES[i] ?? 1;
  for (let i = 0; i <= 3; i++) {
    let index = 2 * i;
    const digit = Math.floor(rest / at(index));
    if (digit % 5 === 4) {
      const index2 = digit === 4 ? index - 1 : index - 2;
      let steps = 0;
      while (steps < form && index < ROMAN_VALUES.length - 1) {
        steps++;
        if (at(index2) - at(index + 1) <= rest) index++;
        else steps = form;
      }
      out += (ROMAN_CHARS[index] ?? '') + (ROMAN_CHARS[index2] ?? '');
      rest += at(index) - at(index2);
    } else {
      if (digit > 4) out += ROMAN_CHARS[index - 1] ?? '';
      out += (ROMAN_CHARS[index] ?? '').repeat(digit % 5);
      rest %= at(index);
    }
  }
  return out;
}

const ROMAN_DIGITS: Record<string, number> = { M: 1000, D: 500, C: 100, L: 50, X: 10, V: 5, I: 1 };

/** Roman numerals to a number, each symbol before a larger one subtracting; undefined if invalid. */
export function fromRoman(text: string): number | undefined {
  let value = text.trim().toUpperCase();
  const negative = value.startsWith('-');
  if (negative) value = value.slice(1);
  let total = 0;
  for (let i = 0; i < value.length; i++) {
    const digit = ROMAN_DIGITS[value.charAt(i)];
    if (digit === undefined) return undefined;
    const next = ROMAN_DIGITS[value.charAt(i + 1)] ?? 0;
    total += digit < next ? -digit : digit;
  }
  return negative && total !== 0 ? -total : total;
}

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MAX_EXACT = 2 ** 53;

/** A text argument (numbers as they'd show), or its error. */
function textArg(arg: Parameters<typeof scalarArg>[0]): string | CellError {
  return toText(scalarArg(arg));
}

registerFunctions([
  {
    name: 'ROMAN',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([number, form]) => {
      const n = integerArg(number);
      if (isCellError(n)) return n;
      const f = typeof form === 'boolean' ? (form ? 0 : 4) : optionalIntegerArg(form, 0);
      if (isCellError(f)) return f;
      if (n < 0 || n > 3999 || f < 0 || f > 4) return VALUE;
      return toRoman(n, f);
    },
  },
  {
    name: 'ARABIC',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([text]) => {
      const t = textArg(text);
      if (isCellError(t)) return t;
      if (t.length > 255) return VALUE;
      return fromRoman(t) ?? VALUE;
    },
  },
  {
    name: 'BASE',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: ([number, radix, minLength]) => {
      const n = integerArg(number);
      if (isCellError(n)) return n;
      const r = integerArg(radix);
      if (isCellError(r)) return r;
      const length = optionalIntegerArg(minLength, 0);
      if (isCellError(length)) return length;
      if (n < 0 || n >= MAX_EXACT || r < 2 || r > 36 || length < 0 || length > 255) return NUM;
      return n.toString(r).toUpperCase().padStart(length, '0');
    },
  },
  {
    name: 'DECIMAL',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([text, radix]) => {
      const t = textArg(text);
      if (isCellError(t)) return t;
      const r = integerArg(radix);
      if (isCellError(r)) return r;
      if (r < 2 || r > 36 || t.length > 255) return NUM;
      let value = 0;
      for (const char of t.toUpperCase()) {
        const digit = DIGITS.indexOf(char);
        if (digit < 0 || digit >= r) return NUM;
        value = value * r + digit;
      }
      return value >= MAX_EXACT ? NUM : value;
    },
  },
]);
