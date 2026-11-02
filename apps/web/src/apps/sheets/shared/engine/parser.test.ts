import { describe, expect, it } from 'vitest';

import { cellError } from '../model/values';

import type { Node } from './ast';
import { tokenize } from './lexer';
import { numberToText } from './numberText';
import { parseFormula } from './parser';
import { printFormula } from './printer';

function ast(formula: string): Node {
  const result = parseFormula(formula);
  if (!result.ok) throw new Error(`${formula}: ${result.error.message}`);
  return result.ast;
}

/** The tree with references reduced to their text, for compact expectations. */
function shape(node: Node): unknown {
  switch (node.type) {
    case 'number':
    case 'string':
    case 'bool':
      return node.value;
    case 'error':
      return node.code;
    case 'ref':
    case 'name':
    case 'table':
      return printFormula(node);
    case 'call':
      return [node.name, ...node.args.map(shape)];
    case 'invoke':
      return ['call', shape(node.callee), ...node.args.map(shape)];
    case 'unary':
      return [`${node.op}x`, shape(node.operand)];
    case 'percent':
      return ['%', shape(node.operand)];
    case 'binary':
      return [node.op, shape(node.left), shape(node.right)];
    case 'paren':
      return ['()', shape(node.inner)];
    case 'array':
      return { array: node.rows };
    case 'spill':
      return `${printFormula(node.ref)}#`;
    case 'missing':
      return '<missing>';
  }
}

const parsed = (formula: string) => shape(ast(formula));

describe('lexer', () => {
  it('reads numbers, text, logicals and errors', () => {
    const kinds = tokenize('=1E3+.5&"a""b"&TRUE&#DIV/0!&#n/a').filter((t) => t.kind !== 'op');
    expect(kinds.map((t) => ('value' in t ? t.value : 'code' in t ? t.code : t.kind))).toEqual([
      1000,
      0.5,
      'a"b',
      true,
      '#DIV/0!',
      '#N/A',
    ]);
  });

  it('knows references from names and functions', () => {
    const kinds = (text: string) => tokenize(text).map((t) => t.kind);
    expect(kinds('A1')).toEqual(['ref']);
    expect(kinds('LOG10(')).toEqual(['func']);
    expect(kinds('A1B')).toEqual(['name']);
    expect(kinds('XFE1')).toEqual(['name']);
    expect(kinds('R1C1')).toEqual(['name']);
    expect(kinds('A:A')).toEqual(['ref']);
    expect(kinds('$3:$5')).toEqual(['ref']);
    expect(kinds("'My Sheet'!B2:C3")).toEqual(['ref']);
    expect(kinds('Sheet1!Rate')).toEqual(['name']);
    expect(kinds('Table1[Col]')).toEqual(['table']);
  });

  it('keeps positions for colouring references', () => {
    const tokens = tokenize('=SUM(A1, Sheet2!B2)');
    const refs = tokens.filter((t) => t.kind === 'ref');
    expect(refs.map((t) => [t.start, t.end])).toEqual([
      [5, 7],
      [9, 18],
    ]);
  });
});

describe('parser', () => {
  it('reads literals', () => {
    expect(parsed('=42')).toBe(42);
    expect(parsed('1.5E-3')).toBe(0.0015);
    expect(parsed('="He said ""hi"""')).toBe('He said "hi"');
    expect(parsed('=true')).toBe(true);
    expect(parsed('=#VALUE!')).toBe('#VALUE!');
  });

  it('follows Excel’s precedence', () => {
    expect(parsed('=1+2*3')).toEqual(['+', 1, ['*', 2, 3]]);
    expect(parsed('=-2^2')).toEqual(['^', ['-x', 2], 2]);
    expect(parsed('=2^-2')).toEqual(['^', 2, ['-x', 2]]);
    expect(parsed('=2^3^2')).toEqual(['^', ['^', 2, 3], 2]);
    expect(parsed('=1&2=3&4')).toEqual(['=', ['&', 1, 2], ['&', 3, 4]]);
    expect(parsed('=1<2<3')).toEqual(['<', ['<', 1, 2], 3]);
    expect(parsed('=10-2-3')).toEqual(['-', ['-', 10, 2], 3]);
    expect(parsed('=50%^2')).toEqual(['^', ['%', 50], 2]);
    expect(parsed('=-A1:B2')).toEqual(['-x', 'A1:B2']);
    expect(parsed('=--A1')).toEqual(['-x', ['-x', 'A1']]);
  });

  it('reads reference operators', () => {
    expect(parsed('=A1:B2 B1:C3')).toEqual([' ', 'A1:B2', 'B1:C3']);
    expect(parsed('=SUM((A1,B2:C3))')).toEqual(['SUM', ['()', [',', 'A1', 'B2:C3']]]);
    expect(parsed('=A1:INDEX(B:B,3)')).toEqual([':', 'A1', ['INDEX', 'B:B', 3]]);
    expect(parsed('=A1 + B1')).toEqual(['+', 'A1', 'B1']);
    expect(parsed('=A1#')).toBe('A1#');
    expect(parsed('=@A1:A10')).toEqual(['@x', 'A1:A10']);
  });

  it('reads sheet-qualified and 3D references', () => {
    expect(ast("='My Sheet'!$A$1")).toMatchObject({
      type: 'ref',
      sheet: 'My Sheet',
      ref: { topAbs: true },
    });
    expect(ast('=SUM(Jan:Mar!B2)')).toMatchObject({
      args: [{ type: 'ref', sheet: 'Jan', sheetEnd: 'Mar' }],
    });
    expect(ast('=Sheet2!#REF!')).toEqual({ type: 'error', code: '#REF!' });
  });

  it('reads functions, dotted names and missing arguments', () => {
    expect(parsed('=sum(1,2)')).toEqual(['SUM', 1, 2]);
    expect(parsed('=_xlfn.STDEV.S(A1:A3)')).toEqual(['STDEV.S', 'A1:A3']);
    expect(parsed('=IF(A1,,2)')).toEqual(['IF', 'A1', '<missing>', 2]);
    expect(parsed('=ROUND(1.5,)')).toEqual(['ROUND', 1.5, '<missing>']);
    expect(parsed('=NOW()')).toEqual(['NOW']);
    expect(parsed('=PI( )')).toEqual(['PI']);
  });

  it('reads calls of the LAMBDA a call or parentheses give', () => {
    expect(parsed('=LAMBDA(x,x+1)(2)')).toEqual(['call', ['LAMBDA', 'x', ['+', 'x', 1]], 2]);
    expect(parsed('=(f)(1)(2,)')).toEqual(['call', ['call', ['()', 'f'], 1], 2, '<missing>']);
    expect(parsed('=LAMBDA(x,x)()')).toEqual(['call', ['LAMBDA', 'x', 'x']]);
  });

  it('reads array constants', () => {
    expect(parsed('={1,2;3,4}')).toEqual({
      array: [
        [1, 2],
        [3, 4],
      ],
    });
    expect(ast('={-1,"a";TRUE,#N/A}')).toEqual({
      type: 'array',
      rows: [
        [-1, 'a'],
        [true, cellError('#N/A')],
      ],
    });
  });

  it('reads names and table references', () => {
    expect(ast('=TaxRate*2')).toMatchObject({ left: { type: 'name', name: 'TaxRate' } });
    expect(ast('=SUM(Sales[Amount])')).toMatchObject({
      args: [{ type: 'table', table: 'Sales', spec: '[Amount]' }],
    });
    expect(ast('=Sales[[#Headers],[Amount]]')).toMatchObject({ spec: '[[#Headers],[Amount]]' });
  });

  it('says where a formula goes wrong', () => {
    const fail = (formula: string) => {
      const result = parseFormula(formula);
      if (result.ok) throw new Error(`${formula} parsed`);
      return result.error;
    };
    expect(fail('=1+')).toMatchObject({ start: 3 });
    expect(fail('=SUM(1,2')).toMatchObject({ message: 'A parenthesis is missing' });
    expect(fail('=(1+2))')).toMatchObject({ start: 6, message: 'Unmatched closing parenthesis' });
    expect(fail('="abc')).toMatchObject({ start: 1 });
    expect(fail('={1,2;3}').message).toMatch(/same length/);
    expect(fail('={1,A1}').message).toMatch(/array constant/);
    expect(fail('=1 2').message).toBe('Unexpected text');
    expect(fail('=').message).toBe('The formula is empty');
    expect(fail('=1E999').message).toMatch(/too large/);
  });
});

describe('printer', () => {
  it('spells formulas back in Excel’s canonical form', () => {
    const roundTrip = (formula: string) => printFormula(ast(formula));
    expect(roundTrip('=sum(a1:b2, $c$3)')).toBe('SUM(A1:B2,$C$3)');
    expect(roundTrip('=-2^2')).toBe('-2^2');
    expect(roundTrip('=(1+2)*3')).toBe('(1+2)*3');
    expect(roundTrip("='it''s'!A1+'My Sheet'!B:B")).toBe("'it''s'!A1+'My Sheet'!B:B");
    expect(roundTrip('={1,-2.5;"x",TRUE}')).toBe('{1,-2.5;"x",TRUE}');
    expect(roundTrip('=IF(A1,,"say ""hi""")')).toBe('IF(A1,,"say ""hi""")');
    expect(roundTrip('=A1:B2 B1:C3')).toBe('A1:B2 B1:C3');
    expect(roundTrip('=SUM((A1,B1))')).toBe('SUM((A1,B1))');
    expect(roundTrip('=A1#+@B1:B3')).toBe('A1#+@B1:B3');
    expect(roundTrip('=1E3+.5')).toBe('1000+0.5');
    expect(roundTrip('=Jan:Mar!A1')).toBe('Jan:Mar!A1');
    expect(roundTrip('=50%')).toBe('50%');
    expect(roundTrip('=_xlfn.CONCAT("a")')).toBe('CONCAT("a")');
  });
});

describe('numbers as text', () => {
  it('spells numbers with up to 15 significant digits', () => {
    expect(numberToText(0.1 + 0.2)).toBe('0.3');
    expect(numberToText(1 / 3)).toBe('0.333333333333333');
    expect(numberToText(-1234.5)).toBe('-1234.5');
    expect(numberToText(100)).toBe('100');
    expect(numberToText(999999999999999)).toBe('999999999999999');
    expect(numberToText(0.000000001)).toBe('0.000000001');
  });

  it('switches to scientific notation for very large and small numbers', () => {
    expect(numberToText(1e15)).toBe('1E+15');
    expect(numberToText(123456789012345680)).toBe('1.23456789012346E+17');
    expect(numberToText(1e-10)).toBe('1E-10');
    expect(numberToText(-2.5e-12)).toBe('-2.5E-12');
    expect(numberToText(1e100)).toBe('1E+100');
  });
});
