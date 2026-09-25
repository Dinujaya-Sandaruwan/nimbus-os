/**
 * A safe arithmetic expression evaluator (no eval): numbers, + - * / % ^,
 * parentheses, unary minus, constants (pi, e) and common functions.
 * Used by Search's inline calculator and the Calculator app.
 */

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
};

const CONSTANTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E };

const TRIG = new Set(['sin', 'cos', 'tan']);
const INVERSE_TRIG = new Set(['asin', 'acos', 'atan']);

export interface EvaluateOptions {
  /** Trigonometric functions take and return degrees instead of radians. */
  degrees?: boolean;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'name'; value: string }
  | { type: 'op'; value: string };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const char = input[i] ?? '';
    if (/\s/.test(char)) {
      i++;
    } else if (/[0-9.]/.test(char)) {
      const match = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(input.slice(i));
      if (!match) throw new Error('Invalid number');
      tokens.push({ type: 'number', value: Number(match[0]) });
      i += match[0].length;
    } else if (/[a-zπ]/i.test(char)) {
      const match = /^[a-zπ]+/i.exec(input.slice(i));
      const name = (match?.[0] ?? '').toLowerCase();
      tokens.push({ type: 'name', value: name });
      i += name.length;
    } else if ('+-*/%^()×÷−!'.includes(char)) {
      const normalized = char === '×' ? '*' : char === '÷' ? '/' : char === '−' ? '-' : char;
      tokens.push({ type: 'op', value: normalized });
      i++;
    } else {
      throw new Error(`Unexpected character ${char}`);
    }
  }
  return tokens;
}

/**
 * Recursive descent parser: expression → term → unary → power → postfix →
 * primary.
 */
export function evaluate(input: string, options: EvaluateOptions = {}): number {
  const tokens = tokenize(input);
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];

  const isOp = (token: Token | undefined, ops: string) =>
    token?.type === 'op' && ops.includes(token.value);

  function expression(): number {
    let value = term();
    while (isOp(peek(), '+-')) {
      const op = take()?.value;
      const right = term();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }

  function term(): number {
    let value = unary();
    while (isOp(peek(), '*/%')) {
      const op = take()?.value;
      const right = unary();
      if (op === '*') value *= right;
      else if (op === '/') value /= right;
      else value %= right;
    }
    return value;
  }

  function unary(): number {
    if (isOp(peek(), '-')) {
      take();
      return -unary();
    }
    if (isOp(peek(), '+')) {
      take();
      return unary();
    }
    return power();
  }

  function postfix(): number {
    let value = primary();
    while (isOp(peek(), '!')) {
      take();
      value = factorial(value);
    }
    return value;
  }

  function power(): number {
    const base = postfix();
    if (isOp(peek(), '^')) {
      take();
      return base ** unary();
    }
    return base;
  }

  function primary(): number {
    const token = take();
    if (!token) throw new Error('Unexpected end of expression');
    if (token.type === 'number') return token.value;
    if (token.type === 'name') {
      const fn = FUNCTIONS[token.value];
      if (fn) {
        if (!isOp(peek(), '(')) throw new Error(`Expected ( after ${token.value}`);
        take();
        const argument = expression();
        if (!isOp(take(), ')')) throw new Error('Expected )');
        const toRadians = options.degrees && TRIG.has(token.value);
        let result = fn(toRadians ? (argument * Math.PI) / 180 : argument);
        if (options.degrees && INVERSE_TRIG.has(token.value)) result = (result * 180) / Math.PI;
        // sin(π) and friends land a hair away from zero; show them as zero.
        if (TRIG.has(token.value) && Math.abs(result) < 1e-12) result = 0;
        return result;
      }
      const constant = CONSTANTS[token.value];
      if (constant !== undefined) return constant;
      throw new Error(`Unknown name ${token.value}`);
    }
    if (token.value === '(') {
      const value = expression();
      if (!isOp(take(), ')')) throw new Error('Expected )');
      return value;
    }
    throw new Error(`Unexpected ${token.value}`);
  }

  const result = expression();
  if (position < tokens.length) throw new Error('Unexpected input');
  return result;
}

/** Evaluates if the input looks like arithmetic; returns null otherwise. */
export function tryEvaluate(input: string, options: EvaluateOptions = {}): number | null {
  if (!/[\d)]/.test(input) || !/[-+*/^%×÷()]|\b(sqrt|sin|cos|tan|ln|log|pi)\b/i.test(input)) {
    return null;
  }
  try {
    const value = evaluate(input, options);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** Formats a result without floating point noise. */
export function formatNumber(value: number, maxDigits = 12): string {
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return value.toLocaleString('en-US');
  const precise = Number(value.toPrecision(maxDigits));
  if (Math.abs(precise) >= 1e15 || (Math.abs(precise) < 1e-6 && precise !== 0)) {
    return precise.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(precise);
}
