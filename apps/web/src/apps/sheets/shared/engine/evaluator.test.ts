import { describe, expect, it } from 'vitest';

import { parseA1 } from '../model/address';
import { cellError, type CellValue } from '../model/values';

import type { Node } from './ast';
import { ArrayValue, RefValue, type Area, type Lazy, type Scalar } from './calcValues';
import { compareValues, parseNumberText, toBool, toNumber, toText } from './coerce';
import { Evaluator, type EvalHost } from './evaluator';
import { registerFunctions } from './functions/registry';
import { parseFormula } from './parser';

/** A workbook of two sheets as a plain map, for evaluating formulas without the engine. */
class TestHost implements EvalHost {
  readonly date1904 = false;
  readonly cells = new Map<string, Scalar>();
  readonly sheets = ['Sheet1', 'Sheet2', 'Sheet3'];
  readonly names = new Map<string, string>();
  readonly spills = new Map<string, Area>();

  set(a1: string, value: CellValue, sheetId = 1): void {
    const ref = parseA1(a1);
    if (!ref) throw new Error(a1);
    this.cells.set(`${sheetId}:${ref.top}:${ref.left}`, value);
  }

  sheetId(name: string): number | undefined {
    const index = this.sheets.findIndex((sheet) => sheet.toUpperCase() === name.toUpperCase());
    return index < 0 ? undefined : index + 1;
  }

  sheetSpan(first: string, last: string): number[] | undefined {
    const a = this.sheetId(first);
    const b = this.sheetId(last);
    if (a === undefined || b === undefined) return undefined;
    const ids: number[] = [];
    for (let id = Math.min(a, b); id <= Math.max(a, b); id++) ids.push(id);
    return ids;
  }

  cellValue(sheetId: number, row: number, col: number): Scalar {
    return this.cells.get(`${sheetId}:${row}:${col}`) ?? null;
  }

  forEachValue(
    area: Area,
    visit: (value: Exclude<Scalar, null>, row: number, col: number) => unknown,
  ): void {
    for (const [key, value] of this.cells) {
      const [sheetId = 0, row = 0, col = 0] = key.split(':').map(Number);
      if (
        value !== null &&
        sheetId === area.sheetId &&
        row >= area.top &&
        row <= area.bottom &&
        col >= area.left &&
        col <= area.right
      )
        visit(value, row, col);
    }
  }

  spillArea(sheetId: number, row: number, col: number): Area | undefined {
    return this.spills.get(`${sheetId}:${row}:${col}`);
  }

  definedName(name: string): Node | undefined {
    const formula = this.names.get(name.toUpperCase());
    const parsed = formula === undefined ? undefined : parseFormula(formula);
    return parsed?.ok ? parsed.ast : undefined;
  }

  now(): number {
    return 0;
  }

  random(): number {
    return 0.5;
  }
}

registerFunctions([
  {
    name: 'T_SUM',
    minArgs: 0,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let total = 0;
      for (const arg of args) {
        if (arg instanceof RefValue)
          ctx.forEachValue(arg, (v) => (total += typeof v === 'number' ? v : 0));
        else if (typeof arg === 'number') total += arg;
      }
      return total;
    },
  },
  {
    name: 'T_ABS',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([x]) => {
      const n = toNumber(x as Scalar);
      return typeof n === 'number' ? Math.abs(n) : n;
    },
  },
  {
    name: 'T_ISERR',
    minArgs: 1,
    maxArgs: 1,
    args: ['valueOrError'],
    call: ([x]) => typeof x === 'object' && x !== null && 'error' in x,
  },
  {
    name: 'T_ROWS',
    minArgs: 1,
    maxArgs: 1,
    args: ['ref'],
    call: ([ref]) => {
      const area = (ref as RefValue).area;
      return area ? area.bottom - area.top + 1 : cellError('#VALUE!');
    },
  },
  {
    name: 'T_IF',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'lazy'],
    call: ([cond, yes, no]) => {
      const lazy = (cond ? yes : no) as Lazy | undefined;
      return lazy ? lazy.value() : false;
    },
  },
]);

function setup() {
  const host = new TestHost();
  const evaluator = new Evaluator(host);
  const calc = (formula: string, at = 'A1'): Scalar | ArrayValue => {
    const parsed = parseFormula(formula);
    if (!parsed.ok) throw new Error(parsed.error.message);
    const cell = parseA1(at);
    return evaluator.evaluateFormula(parsed.ast, 1, cell?.top ?? 0, cell?.left ?? 0);
  };
  const rows = (formula: string) => {
    const result = calc(formula);
    if (!(result instanceof ArrayValue)) throw new Error(`${formula} did not give an array`);
    return Array.from({ length: result.rows }, (_, r) =>
      Array.from({ length: result.cols }, (_, c) => result.get(r, c)),
    );
  };
  return { host, calc, rows };
}

const err = cellError;

describe('coercion', () => {
  it('reads text as numbers the way Excel does', () => {
    expect(parseNumberText(' 12 ')).toBe(12);
    expect(parseNumberText('1,234.5')).toBe(1234.5);
    expect(parseNumberText('$-5')).toBe(-5);
    expect(parseNumberText('-$5')).toBe(-5);
    expect(parseNumberText('(3)')).toBe(-3);
    expect(parseNumberText('50%')).toBe(0.5);
    expect(parseNumberText('1e3')).toBe(1000);
    expect(parseNumberText('.5')).toBe(0.5);
    for (const bad of ['', 'abc', '1,23', '--1', '(-1)', '1 2', '$', '%'])
      expect(parseNumberText(bad)).toBeUndefined();
  });

  it('converts between kinds', () => {
    expect(toNumber(null)).toBe(0);
    expect(toNumber(true)).toBe(1);
    expect(toNumber('a')).toBe(err('#VALUE!'));
    expect(toText(1 / 3)).toBe('0.333333333333333');
    expect(toText(false)).toBe('FALSE');
    expect(toBool('true')).toBe(true);
    expect(toBool('yes')).toBe(err('#VALUE!'));
    expect(toBool(0)).toBe(false);
  });

  it('orders numbers before text before logicals', () => {
    expect(compareValues(1e10, 'a')).toBe(-1);
    expect(compareValues('zzz', false)).toBe(-1);
    expect(compareValues('ABC', 'abc')).toBe(0);
    expect(compareValues('a', 'B')).toBe(-1);
    expect(compareValues(null, 0)).toBe(0);
    expect(compareValues(null, '')).toBe(0);
    expect(compareValues(null, false)).toBe(0);
    expect(compareValues(0.1 + 0.2, 0.3)).toBe(0);
  });
});

describe('operators', () => {
  it('coerces operands as Excel does', () => {
    const { calc } = setup();
    expect(calc('="1"+1')).toBe(2);
    expect(calc('=TRUE+1')).toBe(2);
    expect(calc('="a"+1')).toBe(err('#VALUE!'));
    expect(calc('=1&TRUE')).toBe('1TRUE');
    expect(calc('=0.1+0.2=0.3')).toBe(true);
    expect(calc('="a"="A"')).toBe(true);
    expect(calc('=1<"a"')).toBe(true);
    expect(calc('="z"<TRUE')).toBe(true);
    expect(calc('=-2^2')).toBe(4);
    expect(calc('=2^3^2')).toBe(64);
    expect(calc('=50%')).toBe(0.5);
    expect(calc('=+"x"')).toBe('x');
  });

  it('gives Excel’s errors', () => {
    const { calc } = setup();
    expect(calc('=1/0')).toBe(err('#DIV/0!'));
    expect(calc('=0^0')).toBe(err('#NUM!'));
    expect(calc('=0^-1')).toBe(err('#DIV/0!'));
    expect(calc('=(-8)^(1/3)')).toBe(err('#NUM!'));
    expect(calc('=1E308*10')).toBe(err('#NUM!'));
    expect(calc('=#N/A+1/0')).toBe(err('#N/A'));
    expect(calc('=1/0+#N/A')).toBe(err('#DIV/0!'));
    expect(calc('=NOPE(1)')).toBe(err('#NAME?'));
    expect(calc('=Undefined')).toBe(err('#NAME?'));
    expect(calc('=T_ABS()')).toBe(err('#VALUE!'));
  });

  it('limits text to 32767 characters', () => {
    const { host, calc } = setup();
    host.set('B1', 'x'.repeat(32767));
    expect(calc('=LEN_OK&B1&""')).toBe(err('#NAME?'));
    expect(calc('=B1&""')).toBe('x'.repeat(32767));
    expect(calc('=B1&"y"')).toBe(err('#VALUE!'));
  });

  it('shows floating-point noise in a final sum as 0', () => {
    const { calc } = setup();
    expect(calc('=0.3-0.2-0.1')).toBe(0);
    expect(calc('=1*(0.3-0.2-0.1)')).not.toBe(0);
  });
});

describe('references', () => {
  it('reads cells, blanks as 0 at the top', () => {
    const { host, calc } = setup();
    host.set('B1', 5);
    host.set('B2', 'x', 2);
    expect(calc('=B1*2')).toBe(10);
    expect(calc('=C1')).toBe(0);
    expect(calc('=C1&"!"')).toBe('!');
    expect(calc('=Sheet2!B2')).toBe('x');
    expect(calc("='sheet2'!B2")).toBe('x');
    expect(calc('=Missing!B2')).toBe(err('#REF!'));
  });

  it('broadcasts ranges and arrays', () => {
    const { host, rows } = setup();
    host.set('B1', 1);
    host.set('B2', 2);
    host.set('B3', 3);
    expect(rows('=B1:B3*10')).toEqual([[10], [20], [30]]);
    expect(rows('={1,2,3}+{10;20}')).toEqual([
      [11, 12, 13],
      [21, 22, 23],
    ]);
    expect(rows('={1,2,3}+{10,20}')).toEqual([[11, 22, err('#N/A')]]);
    expect(rows('=B1:B3')).toEqual([[1], [2], [3]]);
    expect(rows('=B1:B4')).toEqual([[1], [2], [3], [0]]);
    expect(rows('=-{1,"a"}')).toEqual([[-1, err('#VALUE!')]]);
  });

  it('applies the range, intersection and union operators', () => {
    const { host, calc } = setup();
    host.set('B2', 7);
    host.set('C3', 1);
    expect(calc('=T_ROWS(A1:B2:B5)')).toBe(5);
    expect(calc('=A1:C3 B2:D4')).toEqual(new ArrayValue(2, 2, [7, 0, 0, 1]));
    expect(calc('=A1:A2 C1:C2')).toBe(err('#NULL!'));
    expect(calc('=T_SUM((B2,C3))')).toBe(8);
    expect(calc('=(B2,C3)+1')).toBe(err('#VALUE!'));
  });

  it('sums across sheets with 3D references', () => {
    const { host, calc } = setup();
    host.set('A1', 1, 1);
    host.set('A1', 2, 2);
    host.set('A1', 4, 3);
    expect(calc('=T_SUM(Sheet1:Sheet3!A1)', 'B1')).toBe(7);
    expect(calc('=T_SUM(Sheet2:Sheet3!A1)', 'B1')).toBe(6);
  });

  it('intersects implicitly with @', () => {
    const { host, calc } = setup();
    host.set('B5', 'five');
    expect(calc('=@B1:B10', 'A5')).toBe('five');
    expect(calc('=@B1:B10', 'A20')).toBe(err('#VALUE!'));
    expect(calc('=@{9,8}')).toBe(9);
  });

  it('reads a spilled range with #', () => {
    const { host, calc } = setup();
    host.set('B1', 1);
    host.set('B2', 2);
    host.spills.set('1:0:1', { sheetId: 1, top: 0, left: 1, bottom: 1, right: 1 });
    expect(calc('=T_SUM(B1#)', 'D1')).toBe(3);
    expect(calc('=C1#', 'D1')).toBe(err('#REF!'));
  });

  it('evaluates defined names', () => {
    const { host, calc } = setup();
    host.set('B1', 0.2);
    host.names.set('RATE', 'Sheet1!$B$1');
    host.names.set('LOOP', 'LOOP+1');
    expect(calc('=100*Rate')).toBe(20);
    expect(calc('=LOOP')).toBe(err('#NAME?'));
  });
});

describe('function calls', () => {
  it('passes arguments by kind', () => {
    const { calc } = setup();
    expect(calc('=T_ROWS(A1:A4)')).toBe(4);
    expect(calc('=T_ROWS(1)')).toBe(err('#VALUE!'));
    expect(calc('=T_ISERR(1/0)')).toBe(true);
    expect(calc('=T_ABS(1/0)')).toBe(err('#DIV/0!'));
    expect(calc('=T_IF(TRUE,1,1/0)')).toBe(1);
    expect(calc('=T_IF(FALSE,1/0)')).toBe(false);
  });

  it('calls value functions once per element of an array', () => {
    const { rows } = setup();
    expect(rows('=T_ABS({-1,2;-3,#N/A})')).toEqual([
      [1, 2],
      [3, err('#N/A')],
    ]);
    expect(rows('=T_ISERR({1,#N/A})')).toEqual([[false, true]]);
  });
});
