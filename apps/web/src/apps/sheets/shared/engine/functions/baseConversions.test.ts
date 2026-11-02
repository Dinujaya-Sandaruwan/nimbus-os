import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';
import { setupEvaluator } from '../testHost';

import './baseConversions';

const err = cellError;

describe('base conversions', () => {
  const { calc } = setupEvaluator();

  it('converts decimal numbers as Excel does', () => {
    expect(calc('=DEC2BIN(9,4)')).toBe('1001');
    expect(calc('=DEC2BIN(-100)')).toBe('1110011100');
    expect(calc('=DEC2BIN(511)')).toBe('111111111');
    expect(calc('=DEC2BIN(512)')).toBe(err('#NUM!'));
    expect(calc('=DEC2BIN(-512)')).toBe('1000000000');
    expect(calc('=DEC2BIN(-513)')).toBe(err('#NUM!'));
    expect(calc('=DEC2BIN(9.9)')).toBe('1001');
    expect(calc('=DEC2BIN("x")')).toBe(err('#VALUE!'));
    expect(calc('=DEC2OCT(58,3)')).toBe('072');
    expect(calc('=DEC2OCT(-100)')).toBe('7777777634');
    expect(calc('=DEC2HEX(100,4)')).toBe('0064');
    expect(calc('=DEC2HEX(-54)')).toBe('FFFFFFFFCA');
    expect(calc('=DEC2HEX(28)')).toBe('1C');
    expect(calc('=DEC2HEX(64,1)')).toBe(err('#NUM!'));
    expect(calc('=DEC2HEX(-54,2)')).toBe('FFFFFFFFCA');
    expect(calc('=DEC2HEX(1,-1)')).toBe(err('#NUM!'));
    expect(calc('=DEC2HEX(1,11)')).toBe(err('#NUM!'));
    expect(calc('=DEC2HEX(1,3.9)')).toBe('001');
    expect(calc('=DEC2HEX(549755813887)')).toBe('7FFFFFFFFF');
    expect(calc('=DEC2HEX(549755813888)')).toBe(err('#NUM!'));
  });

  it('reads binary, octal and hexadecimal with two’s complement', () => {
    expect(calc('=BIN2DEC(1100100)')).toBe(100);
    expect(calc('=BIN2DEC(1111111111)')).toBe(-1);
    expect(calc('=BIN2DEC("12")')).toBe(err('#NUM!'));
    expect(calc('=BIN2DEC("11111111111")')).toBe(err('#NUM!'));
    expect(calc('=BIN2DEC(TRUE)')).toBe(err('#VALUE!'));
    expect(calc('=BIN2HEX(11111011,4)')).toBe('00FB');
    expect(calc('=BIN2HEX(1110)')).toBe('E');
    expect(calc('=BIN2HEX(1111111111)')).toBe('FFFFFFFFFF');
    expect(calc('=BIN2OCT(1001,3)')).toBe('011');
    expect(calc('=BIN2OCT(1100100)')).toBe('144');
    expect(calc('=BIN2OCT(1111111111)')).toBe('7777777777');
    expect(calc('=HEX2BIN("F",8)')).toBe('00001111');
    expect(calc('=HEX2BIN("B7")')).toBe('10110111');
    expect(calc('=HEX2BIN("FFFFFFFFFF")')).toBe('1111111111');
    expect(calc('=HEX2BIN("200")')).toBe(err('#NUM!'));
    expect(calc('=HEX2DEC("A5")')).toBe(165);
    expect(calc('=HEX2DEC("a5")')).toBe(165);
    expect(calc('=HEX2DEC("FFFFFFFF5B")')).toBe(-165);
    expect(calc('=HEX2DEC("3DA408B9")')).toBe(1034160313);
    expect(calc('=HEX2DEC("G")')).toBe(err('#NUM!'));
    expect(calc('=HEX2OCT("F",3)')).toBe('017');
    expect(calc('=HEX2OCT("3B4E")')).toBe('35516');
    expect(calc('=HEX2OCT("FFFFFFFF00")')).toBe('7777777400');
    expect(calc('=OCT2BIN(3,3)')).toBe('011');
    expect(calc('=OCT2BIN(7777777000)')).toBe('1000000000');
    expect(calc('=OCT2DEC(54)')).toBe(44);
    expect(calc('=OCT2DEC(7777777533)')).toBe(-165);
    expect(calc('=OCT2HEX(100,4)')).toBe('0040');
    expect(calc('=OCT2HEX(7777777533)')).toBe('FFFFFFFF5B');
  });

  it('works on bits', () => {
    expect(calc('=BITAND(1,5)')).toBe(1);
    expect(calc('=BITAND(13,25)')).toBe(9);
    expect(calc('=BITOR(23,10)')).toBe(31);
    expect(calc('=BITXOR(5,3)')).toBe(6);
    expect(calc('=BITAND(2^48,1)')).toBe(err('#NUM!'));
    expect(calc('=BITAND(-1,1)')).toBe(err('#NUM!'));
    expect(calc('=BITAND(1.5,1)')).toBe(err('#NUM!'));
    expect(calc('=BITOR(2^47,1)')).toBe(2 ** 47 + 1);
    expect(calc('=BITLSHIFT(4,2)')).toBe(16);
    expect(calc('=BITLSHIFT(4,-2)')).toBe(1);
    expect(calc('=BITRSHIFT(13,2)')).toBe(3);
    expect(calc('=BITRSHIFT(13,-2)')).toBe(52);
    expect(calc('=BITLSHIFT(1,54)')).toBe(err('#NUM!'));
    expect(calc('=BITLSHIFT(1,48)')).toBe(err('#NUM!'));
  });

  it('tests numbers with DELTA and GESTEP', () => {
    expect(calc('=DELTA(5,4)')).toBe(0);
    expect(calc('=DELTA(5,5)')).toBe(1);
    expect(calc('=DELTA(0.5,0)')).toBe(0);
    expect(calc('=DELTA(0)')).toBe(1);
    expect(calc('=DELTA("a")')).toBe(err('#VALUE!'));
    expect(calc('=GESTEP(5,4)')).toBe(1);
    expect(calc('=GESTEP(5,5)')).toBe(1);
    expect(calc('=GESTEP(-4,-5)')).toBe(1);
    expect(calc('=GESTEP(-1)')).toBe(0);
  });
});
