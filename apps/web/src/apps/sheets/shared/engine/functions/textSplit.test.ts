import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './index';

const err = cellError;
const NA = err('#N/A');

describe('TEXTJOIN', () => {
  it('joins values with delimiters, skipping empty ones when asked', () => {
    const { calc, host } = setupEvaluator();
    host.set('A1', 'US Dollar');
    host.set('A2', 'Australian Dollar');
    host.set('A4', 'Euro');
    expect(calc('=TEXTJOIN(", ",TRUE,A1:A4)', 'C1')).toBe('US Dollar, Australian Dollar, Euro');
    expect(calc('=TEXTJOIN(", ",FALSE,A1:A4)', 'C1')).toBe('US Dollar, Australian Dollar, , Euro');
    expect(calc('=TEXTJOIN("-",TRUE,"a","","b",1,TRUE)')).toBe('a-b-1-TRUE');
    expect(calc('=TEXTJOIN("",TRUE,{"a","b";"c","d"})')).toBe('abcd');
    expect(calc('=TEXTJOIN({",",";"},TRUE,1,2,3,4)')).toBe('1,2;3,4');
    expect(calc('=TEXTJOIN(,TRUE,"a","b")')).toBe('ab');
    expect(calc('=TEXTJOIN(",",TRUE,"a",1/0)')).toBe(err('#DIV/0!'));
    expect(calc('=TEXTJOIN(",",TRUE,C5:C9)', 'D1')).toBe('');
    expect(calc('=TEXTJOIN("",TRUE,REPT("a",20000),REPT("b",20000))')).toBe(err('#VALUE!'));
  });
});

describe('TEXTSPLIT', () => {
  it('splits into columns and rows, padding short rows', () => {
    const { calc, rows } = setupEvaluator();
    expect(rows('=TEXTSPLIT("Dakota Lennon Sanchez"," ")')).toEqual([
      ['Dakota', 'Lennon', 'Sanchez'],
    ]);
    expect(rows('=TEXTSPLIT("1,2,3;4,5,6",",",";")')).toEqual([
      [1, 2, 3].map(String),
      [4, 5, 6].map(String),
    ]);
    expect(rows('=TEXTSPLIT("Do. Or do not. There is no try. -Anonymous",,".")')).toEqual([
      ['Do'],
      [' Or do not'],
      [' There is no try'],
      [' -Anonymous'],
    ]);
    expect(rows('=TEXTSPLIT("a,b;c",",",";")')).toEqual([
      ['a', 'b'],
      ['c', NA],
    ]);
    expect(rows('=TEXTSPLIT("a,b;c",",",";",,,"-")')).toEqual([
      ['a', 'b'],
      ['c', '-'],
    ]);
    expect(calc('=TEXTSPLIT("abc",",")')).toBe('abc');
  });

  it('takes several delimiters, ignores empty parts and case when asked', () => {
    const { calc, rows } = setupEvaluator();
    expect(
      rows('=TEXTSPLIT("Do. Or do not. There is no try. -Anonymous",{".","-"},,TRUE)'),
    ).toEqual([['Do', ' Or do not', ' There is no try', ' ', 'Anonymous']]);
    expect(rows('=TEXTSPLIT("a,,b",",")')).toEqual([['a', '', 'b']]);
    expect(rows('=TEXTSPLIT("a,,b",",",,TRUE)')).toEqual([['a', 'b']]);
    expect(rows('=TEXTSPLIT("a, b,c",{",",", "})')).toEqual([['a', 'b', 'c']]);
    expect(rows('=TEXTSPLIT("1x2X3","x")')).toEqual([['1', '2X3']]);
    expect(rows('=TEXTSPLIT("1x2X3","x",,,1)')).toEqual([['1', '2', '3']]);
    expect(calc('=TEXTSPLIT(",,",",",,TRUE)')).toBe(err('#CALC!'));
    expect(calc('=TEXTSPLIT("","x")')).toBe(err('#VALUE!'));
    expect(calc('=TEXTSPLIT("abc","")')).toBe(err('#VALUE!'));
    expect(calc('=TEXTSPLIT("abc","b",,,2)')).toBe(err('#VALUE!'));
    expect(calc('=TEXTSPLIT(1/0,",")')).toBe(err('#DIV/0!'));
  });

  it('keeps the first part of each text when given several', () => {
    const { rows } = setupEvaluator();
    expect(rows('=TEXTSPLIT({"a b";"c d"}," ")')).toEqual([['a'], ['c']]);
  });
});

describe('TEXTBEFORE and TEXTAFTER', () => {
  it('cut at a delimiter, counting from the start or the end', () => {
    const { calc } = setupEvaluator();
    const text = '"Red riding hood\'s, red hood"';
    expect(calc(`=TEXTBEFORE(${text},"hood")`)).toBe('Red riding ');
    expect(calc(`=TEXTBEFORE(${text},"red",2,1)`)).toBe("Red riding hood's, ");
    expect(calc(`=TEXTBEFORE(${text},"red",2)`)).toBe(NA);
    expect(calc(`=TEXTBEFORE(${text},"red",1,1)`)).toBe('');
    expect(calc(`=TEXTBEFORE(${text},"hood",-1)`)).toBe("Red riding hood's, red ");
    expect(calc(`=TEXTAFTER(${text},"hood")`)).toBe("'s, red hood");
    expect(calc(`=TEXTAFTER(${text},"HOOD",2,1)`)).toBe('');
    expect(calc(`=TEXTAFTER(${text},"red",-1)`)).toBe(' hood');
    expect(calc('=TEXTAFTER("a-b_c",{"_","-"})')).toBe('b_c');
    expect(calc('=TEXTBEFORE("a-b_c",{"_","-"},-1)')).toBe('a-b');
  });

  it('match the empty delimiter at once', () => {
    const { calc } = setupEvaluator();
    expect(calc('=TEXTBEFORE("abc","")')).toBe('');
    expect(calc('=TEXTBEFORE("abc","",-1)')).toBe('abc');
    expect(calc('=TEXTAFTER("abc","")')).toBe('abc');
    expect(calc('=TEXTAFTER("abc","",-1)')).toBe('');
  });

  it('treat the ends of the text as a delimiter with match_end', () => {
    const { calc } = setupEvaluator();
    expect(calc('=TEXTBEFORE("a-b","-",2)')).toBe(NA);
    expect(calc('=TEXTBEFORE("a-b","-",2,,1)')).toBe('a-b');
    expect(calc('=TEXTAFTER("a-b","-",2,,1)')).toBe('');
    expect(calc('=TEXTAFTER("a-b","-",-2,,1)')).toBe('a-b');
    expect(calc('=TEXTBEFORE("abc","x",,,1)')).toBe('abc');
    expect(calc('=TEXTBEFORE("a-b","-",3,,1)')).toBe(NA);
  });

  it('give #N/A or if_not_found when there is no match, #VALUE! for bad instances', () => {
    const { calc, rows } = setupEvaluator();
    expect(calc('=TEXTBEFORE("abc","x")')).toBe(NA);
    expect(calc('=TEXTAFTER("abc","x",,,,"none")')).toBe('none');
    expect(calc('=TEXTAFTER("abc","b",,,,1/0)')).toBe('c');
    expect(calc('=TEXTBEFORE(B9,"x")')).toBe(NA);
    expect(calc('=TEXTBEFORE("abc","b",0)')).toBe(err('#VALUE!'));
    expect(calc('=TEXTBEFORE("abc","b",4)')).toBe(err('#VALUE!'));
    expect(calc('=TEXTBEFORE("abc","b",,2)')).toBe(err('#VALUE!'));
    expect(rows('=TEXTAFTER({"a:1";"b:2"},":")')).toEqual([['1'], ['2']]);
  });
});
