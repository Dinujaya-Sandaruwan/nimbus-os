import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './index';

const err = cellError;
const NA = err('#N/A');

describe('IFS', () => {
  it('gives the value of the first true condition', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 93);
    const grade = '=IFS(B1>89,"A",B1>79,"B",B1>69,"C",TRUE,"F")';
    expect(calc(grade)).toBe('A');
    host.set('B1', 72);
    expect(calc(grade)).toBe('C');
    host.set('B1', 12);
    expect(calc(grade)).toBe('F');
    expect(calc('=IFS(FALSE,1)')).toBe(NA);
    expect(calc('=IFS(TRUE,1,1/0,2)')).toBe(1);
    expect(calc('=IFS(FALSE,1/0,TRUE,2)')).toBe(2);
    expect(calc('=IFS(1/0,1,TRUE,2)')).toBe(err('#DIV/0!'));
    expect(calc('=IFS("x",1)')).toBe(err('#VALUE!'));
    expect(calc('=IFS(2,"two")')).toBe('two');
    expect(calc('=IFS(TRUE,1,FALSE)')).toBe(err('#VALUE!'));
  });

  it('works per element given arrays', () => {
    const { rows } = setupEvaluator();
    expect(rows('=IFS({1,5,9}>7,"big",{1,5,9}>3,"mid")')).toEqual([[NA, 'mid', 'big']]);
  });
});

describe('SWITCH', () => {
  it('matches a value of the same type and gives its result', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 2);
    expect(calc('=SWITCH(B1,1,"Sunday",2,"Monday",3,"Tuesday","No match")')).toBe('Monday');
    expect(calc('=SWITCH(99,1,"Sunday",2,"Monday","No match")')).toBe('No match');
    expect(calc('=SWITCH(99,1,"Sunday",2,"Monday")')).toBe(NA);
    expect(calc('=SWITCH("b","A",1,"B",2)')).toBe(2);
    expect(calc('=SWITCH(1,"1","text",1,"number")')).toBe('number');
    expect(calc('=SWITCH(TRUE,1,"one",TRUE,"yes")')).toBe('yes');
    expect(calc('=SWITCH(1,1,"a",1/0,"b")')).toBe('a');
    expect(calc('=SWITCH(2,1/0,"a",2,"b")')).toBe(err('#DIV/0!'));
    expect(calc('=SWITCH(1/0,1,"a","d")')).toBe(err('#DIV/0!'));
  });

  it('works per element of an array expression', () => {
    const { rows } = setupEvaluator();
    expect(rows('=SWITCH({1,2,3},1,"a",2,"b","-")')).toEqual([['a', 'b', '-']]);
  });
});

describe('XOR, IFNA, TRUE and FALSE', () => {
  it('is true when an odd number of arguments are', () => {
    const { calc, host } = setupEvaluator();
    expect(calc('=XOR(3>0,2<9)')).toBe(false);
    expect(calc('=XOR(3>12,4>6)')).toBe(false);
    expect(calc('=XOR(3>12,4<6)')).toBe(true);
    expect(calc('=XOR(TRUE,TRUE,TRUE)')).toBe(true);
    expect(calc('=XOR({1,0,1,1})')).toBe(true);
    host.set('B1', true);
    host.set('B2', 'text');
    expect(calc('=XOR(B1:B3)')).toBe(true);
    expect(calc('=XOR(B2:B3)')).toBe(err('#VALUE!'));
    expect(calc('=XOR("x")')).toBe(err('#VALUE!'));
    expect(calc('=XOR(TRUE,1/0)')).toBe(err('#DIV/0!'));
  });

  it('replaces only #N/A with IFNA', () => {
    const { calc, rows } = setupEvaluator();
    expect(calc('=IFNA(#N/A,"Not found")')).toBe('Not found');
    expect(calc('=IFNA(1/0,"Not found")')).toBe(err('#DIV/0!'));
    expect(calc('=IFNA(5,1/0)')).toBe(5);
    expect(rows('=IFNA({1,#N/A},0)')).toEqual([[1, 0]]);
  });

  it('gives the logicals as functions', () => {
    const { calc } = setupEvaluator();
    expect(calc('=TRUE()')).toBe(true);
    expect(calc('=FALSE()')).toBe(false);
    expect(calc('=TRUE()+1')).toBe(2);
  });
});
