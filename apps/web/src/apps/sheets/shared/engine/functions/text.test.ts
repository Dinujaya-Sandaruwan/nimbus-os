import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './index';

const err = cellError;

describe('cutting text', () => {
  it('takes characters from the left, right and middle', () => {
    const { calc, rows } = setupEvaluator();
    expect(calc('=LEFT("Sale Price",4)')).toBe('Sale');
    expect(calc('=LEFT("Sweden")')).toBe('S');
    expect(calc('=LEFT("abc",)')).toBe('');
    expect(calc('=LEFT("abc",10)')).toBe('abc');
    expect(calc('=LEFT("abc",-1)')).toBe(err('#VALUE!'));
    expect(calc('=LEFT(1234.5,3)')).toBe('123');
    expect(calc('=LEFT(TRUE,2)')).toBe('TR');
    expect(calc('=RIGHT("Sale Price",5)')).toBe('Price');
    expect(calc('=RIGHT("Stock Number")')).toBe('r');
    expect(calc('=RIGHTB("abc",2)')).toBe('bc');
    expect(calc('=MID("Fluid Flow",1,5)')).toBe('Fluid');
    expect(calc('=MID("Fluid Flow",7,20)')).toBe('Flow');
    expect(calc('=MID("Fluid Flow",20,5)')).toBe('');
    expect(calc('=MID("Fluid Flow",0,5)')).toBe(err('#VALUE!'));
    expect(calc('=MID("Fluid Flow",1,-1)')).toBe(err('#VALUE!'));
    expect(calc('=LEFT(1/0,1)')).toBe(err('#DIV/0!'));
    expect(rows('=LEFT({"ab","cd"},{1;2})')).toEqual([
      ['a', 'c'],
      ['ab', 'cd'],
    ]);
  });

  it('counts characters as UTF-16 units', () => {
    const { calc } = setupEvaluator();
    expect(calc('=LEN("Phoenix, AZ")')).toBe(11);
    expect(calc('=LEN("")')).toBe(0);
    expect(calc('=LENB("abc")')).toBe(3);
    expect(calc('=LEN(UNICHAR(128512))')).toBe(2);
  });
});

describe('searching text', () => {
  it('finds text, matching case', () => {
    const { calc } = setupEvaluator();
    expect(calc('=FIND("M","Miriam McGovern")')).toBe(1);
    expect(calc('=FIND("m","Miriam McGovern")')).toBe(6);
    expect(calc('=FIND("M","Miriam McGovern",3)')).toBe(8);
    expect(calc('=FIND("z","abc")')).toBe(err('#VALUE!'));
    expect(calc('=FIND("","abc")')).toBe(1);
    expect(calc('=FIND("","abc",3)')).toBe(3);
    expect(calc('=FIND("a","abc",0)')).toBe(err('#VALUE!'));
    expect(calc('=FIND("a","abc",5)')).toBe(err('#VALUE!'));
    expect(calc('=FINDB("c","abc")')).toBe(3);
  });

  it('searches ignoring case, with wildcards', () => {
    const { calc } = setupEvaluator();
    expect(calc('=SEARCH("e","Statements",6)')).toBe(7);
    expect(calc('=SEARCH("margin","Profit Margin")')).toBe(8);
    expect(calc('=SEARCH("p?o","Profit")')).toBe(1);
    expect(calc('=SEARCH("f*t","Profit")')).toBe(4);
    expect(calc('=SEARCH("~?","Why?")')).toBe(4);
    expect(calc('=SEARCH("~*","a*b")')).toBe(2);
    expect(calc('=SEARCH(".","a.b")')).toBe(2);
    expect(calc('=SEARCH("x","abc")')).toBe(err('#VALUE!'));
    expect(calc('=SEARCHB("B","abc")')).toBe(2);
  });
});

describe('replacing text', () => {
  it('replaces by position', () => {
    const { calc } = setupEvaluator();
    expect(calc('=REPLACE("abcdefghijk",6,5,"*")')).toBe('abcde*k');
    expect(calc('=REPLACE("2009",3,2,"10")')).toBe('2010');
    expect(calc('=REPLACE(123456,1,3,"@")')).toBe('@456');
    expect(calc('=REPLACE("abc",10,1,"Z")')).toBe('abcZ');
    expect(calc('=REPLACE("abc",0,1,"Z")')).toBe(err('#VALUE!'));
    expect(calc('=REPLACEB("abc",2,1,"")')).toBe('ac');
  });

  it('substitutes every or one instance, matching case', () => {
    const { calc } = setupEvaluator();
    expect(calc('=SUBSTITUTE("Sales Data","Sales","Cost")')).toBe('Cost Data');
    expect(calc('=SUBSTITUTE("Quarter 1, 2008","1","2",1)')).toBe('Quarter 2, 2008');
    expect(calc('=SUBSTITUTE("Quarter 1, 2011","1","2",3)')).toBe('Quarter 1, 2012');
    expect(calc('=SUBSTITUTE("aaa","a","b",4)')).toBe('aaa');
    expect(calc('=SUBSTITUTE("aaaa","aa","b")')).toBe('bb');
    expect(calc('=SUBSTITUTE("Abc","a","x")')).toBe('Abc');
    expect(calc('=SUBSTITUTE("abc","","x")')).toBe('abc');
    expect(calc('=SUBSTITUTE("abc","a","x",0)')).toBe(err('#VALUE!'));
  });

  it('keeps results within 32,767 characters', () => {
    const { calc } = setupEvaluator();
    expect(calc('=LEN(REPT("ab",16383))')).toBe(32766);
    expect(calc('=REPT("ab",16384)')).toBe(err('#VALUE!'));
    expect(calc('=SUBSTITUTE(REPT("a",20000),"a","bb")')).toBe(err('#VALUE!'));
    expect(calc('=CONCATENATE(REPT("a",32767),"b")')).toBe(err('#VALUE!'));
  });
});

describe('changing text', () => {
  it('changes case', () => {
    const { calc } = setupEvaluator();
    expect(calc('=UPPER("total")')).toBe('TOTAL');
    expect(calc('=LOWER("E. E. Cummings")')).toBe('e. e. cummings');
    expect(calc('=UPPER("straße")')).toBe('STRAßE');
    expect(calc('=PROPER("this is a TITLE")')).toBe('This Is A Title');
    expect(calc('=PROPER("2-way street")')).toBe('2-Way Street');
    expect(calc('=PROPER("76BudGet")')).toBe('76Budget');
    expect(calc('=PROPER("don\'t")')).toBe("Don'T");
  });

  it('trims spaces and cleans control characters', () => {
    const { calc } = setupEvaluator();
    expect(calc('=TRIM("  First   Quarter  Earnings ")')).toBe('First Quarter Earnings');
    expect(calc('=LEN(TRIM(CHAR(160)&"a"))')).toBe(2);
    expect(calc('=CLEAN(CHAR(9)&"Monthly report"&CHAR(10))')).toBe('Monthly report');
    expect(calc('=LEN(CLEAN(CHAR(127)))')).toBe(1);
  });

  it('repeats, compares and joins', () => {
    const { calc, rows } = setupEvaluator();
    expect(calc('=REPT("*-",3)')).toBe('*-*-*-');
    expect(calc('=REPT("a",2.9)')).toBe('aa');
    expect(calc('=REPT("a",-1)')).toBe(err('#VALUE!'));
    expect(calc('=EXACT("word","Word")')).toBe(false);
    expect(calc('=EXACT(1,"1")')).toBe(true);
    expect(calc('=CONCATENATE("Stream population for ","brook trout"," is ",32,"/mile")')).toBe(
      'Stream population for brook trout is 32/mile',
    );
    expect(rows('=CONCATENATE({"a";"b"},"!")')).toEqual([['a!'], ['b!']]);
    expect(calc('=T("Rainfall")')).toBe('Rainfall');
    expect(calc('=T(19)')).toBe('');
    expect(calc('=T(TRUE)')).toBe('');
    expect(calc('=T(1/0)')).toBe(err('#DIV/0!'));
    expect(calc('=ASC("abc")&DBCS("d")')).toBe('abcd');
  });
});

describe('character codes', () => {
  it('maps codes through Windows-1252', () => {
    const { calc } = setupEvaluator();
    expect(calc('=CHAR(65)')).toBe('A');
    expect(calc('=CHAR(33)')).toBe('!');
    expect(calc('=CHAR(128)')).toBe('€');
    expect(calc('=CHAR(233)')).toBe('é');
    expect(calc('=CHAR(0)')).toBe(err('#VALUE!'));
    expect(calc('=CHAR(256)')).toBe(err('#VALUE!'));
    expect(calc('=CODE("A")')).toBe(65);
    expect(calc('=CODE("Alphabet")')).toBe(65);
    expect(calc('=CODE("€")')).toBe(128);
    expect(calc('=CODE("—")')).toBe(151);
    expect(calc('=CODE("ā")')).toBe(63);
    expect(calc('=CODE("")')).toBe(err('#VALUE!'));
  });

  it('maps Unicode code points', () => {
    const { calc } = setupEvaluator();
    expect(calc('=UNICHAR(66)')).toBe('B');
    expect(calc('=UNICHAR(32)')).toBe(' ');
    expect(calc('=UNICHAR(0)')).toBe(err('#VALUE!'));
    expect(calc('=UNICHAR(55296)')).toBe(err('#N/A'));
    expect(calc('=UNICHAR(1114112)')).toBe(err('#VALUE!'));
    expect(calc('=UNICODE(" ")')).toBe(32);
    expect(calc('=UNICODE("B")')).toBe(66);
    expect(calc('=UNICODE(UNICHAR(128512))')).toBe(128512);
    expect(calc('=UNICODE("")')).toBe(err('#VALUE!'));
  });

  it('encodes text for URLs', () => {
    const { calc } = setupEvaluator();
    expect(
      calc('=ENCODEURL("http://contoso.sharepoint.com/Finance/Profit and Loss Statement.xlsx")'),
    ).toBe('http%3A%2F%2Fcontoso.sharepoint.com%2FFinance%2FProfit%20and%20Loss%20Statement.xlsx');
    expect(calc('=ENCODEURL("a!b~c_d-e.f(g)")')).toBe('a%21b~c_d-e.f%28g%29');
    expect(calc('=ENCODEURL("é")')).toBe('%C3%A9');
  });
});
