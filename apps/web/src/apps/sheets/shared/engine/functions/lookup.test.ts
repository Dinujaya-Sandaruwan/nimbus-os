import { describe, expect, it } from 'vitest';

import { cellError, type CellValue } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './lookup';

const err = cellError;

/** A Sheet1 with rows of values from A1 across and down. */
function sheet(rows: CellValue[][] = []) {
  const setup = setupEvaluator();
  rows.forEach((row, r) => {
    row.forEach((value, c) => {
      if (value !== null) setup.host.set(`${String.fromCharCode(65 + c)}${String(r + 1)}`, value);
    });
  });
  return setup;
}

// Excel's VLOOKUP example: a parts list sorted by density.
const DENSITY: CellValue[][] = [
  [0.457, 3.55, 500],
  [0.525, 3.25, 400],
  [0.606, 2.93, 300],
  [0.675, 2.75, 250],
  [0.746, 2.57, 200],
  [0.835, 2.38, 15],
  [0.946, 2.17, 100],
  [1.09, 1.95, 50],
  [1.29, 1.71, 0],
];

describe('VLOOKUP and HLOOKUP', () => {
  it('finds the largest value not above the lookup value in sorted data', () => {
    const { calc } = sheet(DENSITY);
    expect(calc('=VLOOKUP(1,A1:C9,2)')).toBe(2.17);
    expect(calc('=VLOOKUP(1,A1:C9,3,TRUE)')).toBe(100);
    expect(calc('=VLOOKUP(0.7,A1:C9,3,FALSE)')).toBe(err('#N/A'));
    expect(calc('=VLOOKUP(0.1,A1:C9,2,TRUE)')).toBe(err('#N/A'));
    expect(calc('=VLOOKUP(2,A1:C9,2,TRUE)')).toBe(1.71);
    expect(calc('=VLOOKUP(2,A:C,2,TRUE)')).toBe(1.71);
  });

  it('matches exactly, ignoring case and with wildcards', () => {
    const { calc } = sheet([
      ['apple', 1],
      ['Banana', 2],
      ['cherry', 3],
      ['a*b', 4],
    ]);
    expect(calc('=VLOOKUP("banana",A1:B4,2,FALSE)')).toBe(2);
    expect(calc('=VLOOKUP("ch*",A1:B4,2,FALSE)')).toBe(3);
    expect(calc('=VLOOKUP("?anana",A1:B4,2,0)')).toBe(2);
    expect(calc('=VLOOKUP("a~*b",A1:B4,2,0)')).toBe(4);
    expect(calc('=VLOOKUP("pear",A:B,2,0)')).toBe(err('#N/A'));
    expect(calc('=VLOOKUP("apple",A1:B4,3,0)')).toBe(err('#REF!'));
    expect(calc('=VLOOKUP("apple",A1:B4,0,0)')).toBe(err('#VALUE!'));
    expect(calc('=VLOOKUP(D1,A1:B4,2,0)')).toBe(err('#N/A'));
    // An empty range_lookup is FALSE.
    expect(calc('=VLOOKUP("cherry",A1:B4,2,)')).toBe(3);
  });

  it('keeps types apart and skips other types in a binary search', () => {
    const { calc } = sheet([[1], ['x'], [3], [5], [true]]);
    expect(calc('=VLOOKUP(4,A1:A5,1)')).toBe(3);
    expect(calc('=VLOOKUP("1",A1:A5,1,FALSE)')).toBe(err('#N/A'));
    expect(calc('=VLOOKUP(TRUE,A1:A5,1,FALSE)')).toBe(true);
    expect(calc('=VLOOKUP("y",A1:A5,1)')).toBe('x');
  });

  it('looks up arrays and spills over an array of lookup values', () => {
    const { calc, rows } = sheet();
    expect(calc('=VLOOKUP(2,{1,"a";2,"b";3,"c"},2,FALSE)')).toBe('b');
    expect(rows('=VLOOKUP({1;3},{1,"a";2,"b";3,"c"},2,FALSE)')).toEqual([['a'], ['c']]);
    expect(calc('=HLOOKUP("b",{"a","b","c";4,5,6},2,FALSE)')).toBe(5);
    expect(calc('=HLOOKUP(2.5,{1,2,3;4,5,6},2)')).toBe(5);
    expect(calc('=HLOOKUP("a",{"a";1},3,0)')).toBe(err('#REF!'));
  });
});

describe('MATCH', () => {
  it('matches with each match_type', () => {
    const { calc } = sheet([[25], [38], [40], [41]]);
    expect(calc('=MATCH(39,A1:A4,1)')).toBe(2);
    expect(calc('=MATCH(41,A1:A4,0)')).toBe(4);
    expect(calc('=MATCH(40,A1:A4,-1)')).toBe(err('#N/A'));
    expect(calc('=MATCH(39,A1:A4)')).toBe(2);
    expect(calc('=MATCH(39,A:A)')).toBe(2);
    expect(calc('=MATCH(1,A1:B4,0)')).toBe(err('#N/A'));
    expect(calc('=MATCH(39,{50,40,30},-1)')).toBe(2);
    expect(calc('=MATCH("b?",{"a","bc","b"},0)')).toBe(2);
    expect(calc('=MATCH(2,{1,2,2,2,3})')).toBe(4);
  });
});

describe('LOOKUP', () => {
  it('reads the matching position of a result vector', () => {
    const { calc } = sheet([
      [4.14, 'red'],
      [4.19, 'orange'],
      [5.17, 'yellow'],
      [5.77, 'green'],
      [6.39, 'blue'],
    ]);
    expect(calc('=LOOKUP(4.19,A1:A5,B1:B5)')).toBe('orange');
    expect(calc('=LOOKUP(5,A1:A5,B1:B5)')).toBe('orange');
    expect(calc('=LOOKUP(7.66,A1:A5,B1:B5)')).toBe('blue');
    expect(calc('=LOOKUP(0,A1:A5,B1:B5)')).toBe(err('#N/A'));
    // A reference reads on past its end.
    expect(calc('=LOOKUP(6,A1:A5,B1)')).toBe('green');
  });

  it('searches the first row or column of an array and reads the last', () => {
    const { calc } = sheet();
    expect(calc('=LOOKUP("C",{"a","b","c","d";1,2,3,4})')).toBe(3);
    expect(calc('=LOOKUP("bump",{"a",1;"b",2;"c",3})')).toBe(2);
  });
});

describe('CHOOSE, ROWS, COLUMNS and AREAS', () => {
  it('picks an argument, keeping references', () => {
    const { calc, rows } = sheet([
      [1, 10],
      [2, 20],
    ]);
    expect(calc('=CHOOSE(2,"a","b","c")')).toBe('b');
    expect(calc('=CHOOSE(2.9,"a","b","c")')).toBe('b');
    expect(calc('=CHOOSE(4,"a","b","c")')).toBe(err('#VALUE!'));
    expect(calc('=CHOOSE(0,"a")')).toBe(err('#VALUE!'));
    expect(calc('=ROWS(CHOOSE(2,A1,A1:B2))')).toBe(2);
    expect(rows('=CHOOSE({1,2},"a","b")')).toEqual([['a', 'b']]);
  });

  it('measures references and arrays', () => {
    const { calc } = sheet();
    expect(calc('=ROWS(C1:E4)')).toBe(4);
    expect(calc('=COLUMNS(C1:E4)')).toBe(3);
    expect(calc('=ROWS({1,2,3;4,5,6})')).toBe(2);
    expect(calc('=COLUMNS({1,2,3;4,5,6})')).toBe(3);
    expect(calc('=ROWS(5)')).toBe(1);
    expect(calc('=ROWS((A1:A2,B1:B3))')).toBe(err('#REF!'));
    expect(calc('=AREAS((B2:D4,E5,F6:I9))')).toBe(3);
    expect(calc('=AREAS(B2:D4)')).toBe(1);
  });
});
