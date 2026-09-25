/**
 * The Calculator's input model: an expression typed key by key, a live
 * preview, and the result after "=". Display symbols (× ÷ −) are kept in
 * the expression and understood by the evaluator.
 */
import { evaluate, formatNumber } from '@/lib/expression';

export interface CalculatorState {
  expression: string;
  /** Set right after "=", so the next digit starts a new calculation. */
  result: string | null;
  error: string | null;
  degrees: boolean;
  history: { expression: string; result: string }[];
}

export const INITIAL: CalculatorState = {
  expression: '',
  result: null,
  error: null,
  degrees: false,
  history: [],
};

export type Key =
  | { type: 'digit'; value: string }
  | { type: 'operator'; value: '+' | '−' | '×' | '÷' | '^' }
  | { type: 'text'; value: string }
  | { type: 'clear' }
  | { type: 'backspace' }
  | { type: 'negate' }
  | { type: 'percent' }
  | { type: 'equals' }
  | { type: 'angle' }
  | { type: 'recall'; expression: string };

const OPERATORS = '+−×÷^';
const HISTORY_LIMIT = 50;

/** Plain number text (no grouping commas), for continuing a calculation. */
function plain(value: number): string {
  return formatNumber(value).replace(/,/g, '');
}

/** Index where the last number in the expression starts, or -1. */
function lastNumberStart(expression: string): number {
  const match = /(\d+\.?\d*|\.\d+)$/.exec(expression);
  return match ? expression.length - match[0].length : -1;
}

export function preview(state: CalculatorState): string | null {
  if (!state.expression || state.result !== null) return null;
  try {
    const value = evaluate(state.expression, { degrees: state.degrees });
    return Number.isFinite(value) ? formatNumber(value) : null;
  } catch {
    return null;
  }
}

export function press(state: CalculatorState, key: Key): CalculatorState {
  const fresh = state.result !== null;
  const base = { ...state, error: null };
  switch (key.type) {
    case 'digit': {
      const expression = fresh ? '' : state.expression;
      // One decimal point per number.
      if (key.value === '.') {
        const start = lastNumberStart(expression);
        if (start >= 0 && expression.slice(start).includes('.')) return base;
      }
      return { ...base, result: null, expression: expression + key.value };
    }
    case 'operator': {
      let expression = fresh ? (state.result ?? '') : state.expression;
      // A second operator replaces the first, except "−" which may start a number.
      const last = expression.at(-1) ?? '';
      if (OPERATORS.includes(last) && !(key.value === '−' && last !== '−')) {
        expression = expression.slice(0, -1);
      }
      if (!expression && key.value !== '−') return base;
      return { ...base, result: null, expression: expression + key.value };
    }
    case 'text': {
      // Functions and constants after a result act on a new expression, but
      // a postfix or power continues from the result.
      const continues = /^[!)^²]/.test(key.value);
      const expression = fresh ? (continues ? (state.result ?? '') : '') : state.expression;
      return { ...base, result: null, expression: expression + key.value };
    }
    case 'clear':
      return state.expression || state.result !== null
        ? { ...base, expression: '', result: null }
        : { ...base, history: [] };
    case 'backspace':
      if (fresh) return { ...base, result: null, expression: '' };
      // Remove whole function names such as "sin(" at once.
      return {
        ...base,
        expression: state.expression.replace(/([a-zπ]+\(|.)$/, ''),
      };
    case 'negate': {
      const expression = fresh ? (state.result ?? '') : state.expression;
      const start = lastNumberStart(expression);
      if (start < 0) return { ...base, result: null, expression: `${expression}−` };
      const before = expression.slice(0, start);
      const number = expression.slice(start);
      // Toggle a unary minus in front of the last number.
      const toggled = before.endsWith('(−')
        ? `${before.slice(0, -2)}${number}`
        : `${before}(−${number}`;
      return { ...base, result: null, expression: toggled };
    }
    case 'percent': {
      const expression = fresh ? (state.result ?? '') : state.expression;
      const start = lastNumberStart(expression);
      if (start < 0) return base;
      const value = Number(expression.slice(start)) / 100;
      return { ...base, result: null, expression: expression.slice(0, start) + plain(value) };
    }
    case 'equals': {
      if (!state.expression || fresh) return base;
      // Close any brackets left open.
      const open =
        (state.expression.match(/\(/g) ?? []).length - (state.expression.match(/\)/g) ?? []).length;
      const expression = state.expression + ')'.repeat(Math.max(0, open));
      try {
        const value = evaluate(expression, { degrees: state.degrees });
        if (!Number.isFinite(value)) return { ...base, error: 'Not a number' };
        const result = plain(value);
        return {
          ...base,
          expression,
          result,
          history: [{ expression, result }, ...state.history].slice(0, HISTORY_LIMIT),
        };
      } catch {
        return { ...base, error: 'Error' };
      }
    }
    case 'angle':
      return { ...base, degrees: !state.degrees };
    case 'recall':
      return { ...base, result: null, expression: key.expression };
  }
}
