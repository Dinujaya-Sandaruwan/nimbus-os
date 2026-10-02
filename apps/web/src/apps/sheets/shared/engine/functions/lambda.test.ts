import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { extractDeps } from '../deps';
import { parseFormula } from '../parser';
import { printFormula } from '../printer';
import { setupEvaluator } from '../testHost';

import './index';

const err = cellError;

function reprint(formula: string): string {
  const parsed = parseFormula(formula);
  if (!parsed.ok) throw new Error(parsed.error.message);
  return printFormula(parsed.ast);
}

describe('LAMBDA syntax', () => {
  it('reads and prints calls straight after a call or parentheses', () => {
    expect(reprint('=LAMBDA(x,x+1)(2)')).toBe('LAMBDA(x,x+1)(2)');
    expect(reprint('=LAMBDA(x,LAMBDA(y,x+y))(1)(2)')).toBe('LAMBDA(x,LAMBDA(y,x+y))(1)(2)');
    expect(reprint('=(F)(1,)')).toBe('(F)(1,)');
    expect(reprint('=LAMBDA(x,x)()')).toBe('LAMBDA(x,x)()');
  });

  it('makes a formula calling a LAMBDA by name depend on that name', () => {
    const resolver = {
      sheetId: () => 1,
      sheetSpan: () => [1],
      definedName: () => undefined,
    };
    const parsed = parseFormula('=TOCELSIUS(A1)+LAMBDA(x,x)(SUM(B1))');
    if (!parsed.ok) throw new Error('parse');
    const deps = extractDeps(parsed.ast, 1, resolver);
    expect(deps.names).toContain('TOCELSIUS');
    expect(deps.names).not.toContain('SUM');
    expect(deps.cells).toHaveLength(2);
  });
});

describe('LAMBDA', () => {
  it('is called in place', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 104);
    expect(calc('=LAMBDA(number,number+1)(1)')).toBe(2);
    expect(calc('=LAMBDA(temp,(5/9)*(temp-32))(B1)')).toBe(40);
    expect(calc('=LAMBDA(x,y,(x^2+y^2)^0.5)(3,4)')).toBe(5);
    expect(calc('=LAMBDA(42)()')).toBe(42);
    expect(calc('=LAMBDA(x,LAMBDA(y,x*10+y))(1)(2)')).toBe(12);
    expect(calc('=(LAMBDA(x,x*2))(4)')).toBe(8);
  });

  it('shows #CALC! when left uncalled, #VALUE! for the wrong arguments or parameters', () => {
    const { calc } = setupEvaluator();
    expect(calc('=LAMBDA(x,x+1)')).toBe(err('#CALC!'));
    expect(calc('=LAMBDA(x,x+1)+1')).toBe(err('#CALC!'));
    expect(calc('=LAMBDA(x,x+1)(1,2)')).toBe(err('#VALUE!'));
    expect(calc('=LAMBDA(x,y,x+1)(1)')).toBe(err('#VALUE!'));
    expect(calc('=LAMBDA(x,x,1)(1,2)')).toBe(err('#VALUE!'));
    expect(calc('=LAMBDA(a.b,1)(1)')).toBe(err('#VALUE!'));
    expect(calc('=LAMBDA(1,2,3)(1,2)')).toBe(err('#VALUE!'));
    expect(calc('=LAMBDA(x,)(1)')).toBe(err('#VALUE!'));
    expect(calc('=SUM(1)(2)')).toBe(err('#VALUE!'));
    expect(calc('=(1/0)(2)')).toBe(err('#DIV/0!'));
  });

  it('takes the single letters R and C as parameters', () => {
    const { calc } = setupEvaluator();
    expect(calc('=LAMBDA(r,c,r*10+c)(2,3)')).toBe(23);
  });

  it('passes errors and references as they are', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 1);
    host.set('B2', 2);
    expect(calc('=LAMBDA(x,IFERROR(x,"bad"))(1/0)')).toBe('bad');
    expect(calc('=LAMBDA(r,SUM(r)*COUNT(r))(B1:B3)')).toBe(6);
    expect(calc('=LAMBDA(r,ROW(r))(B2)')).toBe(2);
  });

  it('is named by LET and passed to other LAMBDAs', () => {
    const { calc } = setupEvaluator();
    expect(calc('=LET(double,LAMBDA(x,x*2),double(5)+double(1))')).toBe(12);
    expect(calc('=LET(n,10,add,LAMBDA(x,x+n),LET(n,1,add(1)))')).toBe(11);
    expect(calc('=LAMBDA(f,v,f(f(v)))(LAMBDA(x,x*3),2)')).toBe(18);
    expect(calc('=LET(x,1,x(2))')).toBe(err('#VALUE!'));
    expect(calc('=NOSUCHFN(2)')).toBe(err('#NAME?'));
  });

  it('is named by a defined name, which may call itself', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 104);
    host.names.set('TOCELSIUS', 'LAMBDA(temp,(5/9)*(temp-32))');
    host.names.set('FACT', 'LAMBDA(n,IF(n<=1,1,n*FACT(n-1)))');
    host.names.set('FOREVER', 'LAMBDA(n,FOREVER(n+1))');
    host.names.set('PLAIN', '5');
    expect(calc('=TOCELSIUS(B1)')).toBe(40);
    expect(calc('=tocelsius(212)')).toBe(100);
    expect(calc('=FACT(5)')).toBe(120);
    expect(calc('=FACT(170)')).toBeCloseTo(7.257415615307994e306, -290);
    expect(calc('=FOREVER(1)')).toBe(err('#NUM!'));
    expect(calc('=PLAIN(1)')).toBe(err('#VALUE!'));
    expect(calc('=TOCELSIUS')).toBe(err('#CALC!'));
  });

  it('tells left-out arguments with ISOMITTED', () => {
    const { calc } = setupEvaluator();
    const fn = 'LAMBDA(x,y,IF(ISOMITTED(y),"Missing second argument",x+y))';
    expect(calc(`=${fn}(1,)`)).toBe('Missing second argument');
    expect(calc(`=${fn}(1,2)`)).toBe(3);
    expect(calc('=LAMBDA(x,y,y)(1,)')).toBe(0);
    expect(calc('=LAMBDA(x,ISOMITTED(x))(0)')).toBe(false);
    expect(calc('=ISOMITTED(1)')).toBe(false);
    expect(calc('=LET(y,1,ISOMITTED(y))')).toBe(false);
  });
});

describe('MAP, REDUCE, SCAN, BYROW, BYCOL and MAKEARRAY', () => {
  it('MAKEARRAY builds an array from row and column numbers', () => {
    const { calc, rows } = setupEvaluator();
    expect(rows('=MAKEARRAY(3,3,LAMBDA(r,c,r*c))')).toEqual([
      [1, 2, 3],
      [2, 4, 6],
      [3, 6, 9],
    ]);
    expect(rows('=MAKEARRAY(1,2,LAMBDA(r,c,c))')).toEqual([[1, 2]]);
    expect(calc('=MAKEARRAY(0,2,LAMBDA(r,c,c))')).toBe(err('#VALUE!'));
    expect(calc('=MAKEARRAY(2,2,LAMBDA(r,r))')).toBe(err('#VALUE!'));
    expect(calc('=MAKEARRAY(2,2,5)')).toBe(err('#VALUE!'));
    expect(rows('=MAKEARRAY(1,2,LAMBDA(r,c,{1,2}))')).toEqual([[err('#CALC!'), err('#CALC!')]]);
  });

  it('REDUCE folds an array into one value', () => {
    const { calc, host } = setupEvaluator();
    host.set('B1', 1);
    host.set('B2', 2);
    host.set('B3', 3);
    expect(calc('=REDUCE(,{1,2,3},LAMBDA(a,b,a+b))')).toBe(6);
    expect(calc('=REDUCE(1,{1,2;3,4},LAMBDA(a,b,a*b))')).toBe(24);
    expect(calc('=REDUCE(0,B1:B3,LAMBDA(a,b,IF(b>1,a+b^2,a)))')).toBe(13);
    expect(calc('=REDUCE("",{"a","b"},LAMBDA(a,b,a&b))')).toBe('ab');
    expect(calc('=REDUCE(0,{1,2},LAMBDA(a,a))')).toBe(err('#VALUE!'));
  });

  it('SCAN gives every step of the fold, in the array’s shape', () => {
    const { rows } = setupEvaluator();
    expect(rows('=SCAN(0,{1,2,3},LAMBDA(a,b,a+b))')).toEqual([[1, 3, 6]]);
    expect(rows('=SCAN("",{"a","b";"c","d"},LAMBDA(t,i,t&i))')).toEqual([
      ['a', 'ab'],
      ['abc', 'abcd'],
    ]);
  });

  it('BYROW and BYCOL call the LAMBDA with each row or column', () => {
    const { calc, rows, host } = setupEvaluator();
    host.set('B1', 1);
    host.set('C1', 2);
    host.set('B2', 3);
    host.set('C2', 4);
    expect(rows('=BYROW(B1:C2,LAMBDA(r,SUM(r)))')).toEqual([[3], [7]]);
    expect(rows('=BYCOL(B1:C2,LAMBDA(c,MAX(c)))')).toEqual([[3, 4]]);
    expect(rows('=BYROW({1,2;3,4},LAMBDA(r,SUM(r)))')).toEqual([[3], [7]]);
    expect(rows('=BYROW(B1:C2,LAMBDA(r,ROW(r)))')).toEqual([[1], [2]]);
    expect(calc('=BYROW({1,2},LAMBDA(r,r))')).toBe(err('#CALC!'));
    expect(rows('=BYCOL({1,2},LAMBDA(c,c))')).toEqual([[1, 2]]);
  });

  it('MAP calls the LAMBDA with the elements at each position', () => {
    const { calc, rows, host } = setupEvaluator();
    host.set('B1', 1);
    host.set('B2', 5);
    expect(rows('=MAP({1,2;3,4},LAMBDA(a,a*2))')).toEqual([
      [2, 4],
      [6, 8],
    ]);
    expect(rows('=MAP({1,2},{10,20},LAMBDA(a,b,a+b))')).toEqual([[11, 22]]);
    expect(rows('=MAP({1,2,3},10,LAMBDA(a,b,a*b))')).toEqual([[10, 20, 30]]);
    expect(rows('=MAP({1,2,3},{1,2},LAMBDA(a,b,a+b))')).toEqual([[2, 4, err('#N/A')]]);
    expect(rows('=MAP(B1:B2,LAMBDA(c,ROW(c)*10+c))')).toEqual([[11], [25]]);
    expect(calc('=MAP({1,2},LAMBDA(a,b,a))')).toBe(err('#VALUE!'));
    expect(rows('=MAP({1,2},LAMBDA(a,IF(a>1,a)))')).toEqual([[false, 2]]);
  });
});
