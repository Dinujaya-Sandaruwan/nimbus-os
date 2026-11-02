import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('products and sums of squares', () => {
  it('multiplies the numbers in its arguments', () => {
    const { calc } = mathSheet({ B1: 5, B2: 15, B3: 30, B4: 'x', B5: true });
    expect(calc('=PRODUCT(5,15,30)')).toBe(2250);
    expect(calc('=PRODUCT(B1:B5,2)')).toBe(4500);
    expect(calc('=PRODUCT(C1:C5)')).toBe(0);
    expect(calc('=PRODUCT("x")')).toBe(err('#VALUE!'));
    expect(calc('=SUMSQ(3,4)')).toBe(25);
    expect(calc('=SUMSQ(B1:B5)')).toBe(1150);
  });

  it('sums products of arrays of one size', () => {
    const { calc } = mathSheet({ B1: 2, B2: 'a', B3: 4, C1: 3, C2: 5, C3: 1 });
    expect(calc('=SUMPRODUCT({3,4;8,6;1,9},{2,7;6,7;5,3})')).toBe(156);
    expect(calc('=SUMPRODUCT(B1:B3,C1:C3)')).toBe(10);
    expect(calc('=SUMPRODUCT((B1:B3>2)*C1:C3)')).toBe(6);
    expect(calc('=SUMPRODUCT({1,2},{1,2,3})')).toBe(err('#VALUE!'));
    expect(calc('=SUMPRODUCT({1,#N/A})')).toBe(err('#N/A'));
    expect(calc('=SUMPRODUCT(B1:B3)')).toBe(6);
  });

  it('sums squares of paired values', () => {
    const { calc } = mathSheet();
    const x = '{2,3,9,1,8,7,5}';
    const y = '{6,5,11,7,5,4,4}';
    expect(calc(`=SUMX2MY2(${x},${y})`)).toBe(-55);
    expect(calc(`=SUMX2PY2(${x},${y})`)).toBe(521);
    expect(calc(`=SUMXMY2(${x},${y})`)).toBe(79);
    expect(calc('=SUMXMY2({1,2},{1,2,3})')).toBe(err('#N/A'));
    expect(calc('=SUMXMY2({1,"a",3},{2,2,2})')).toBe(2);
  });
});

describe('arithmetic', () => {
  it('takes remainders and quotients', () => {
    const { calc } = mathSheet();
    expect(calc('=MOD(3,2)')).toBe(1);
    expect(calc('=MOD(-3,2)')).toBe(1);
    expect(calc('=MOD(3,-2)')).toBe(-1);
    expect(calc('=MOD(-3,-2)')).toBe(-1);
    expect(calc('=MOD(6,3)')).toBe(0);
    expect(calc('=MOD(1,0)')).toBe(err('#DIV/0!'));
    expect(calc('=QUOTIENT(5,2)')).toBe(2);
    expect(calc('=QUOTIENT(4.5,3.1)')).toBe(1);
    expect(calc('=QUOTIENT(-10,3)')).toBe(-3);
    expect(calc('=QUOTIENT(1,0)')).toBe(err('#DIV/0!'));
    expect(calc('=SIGN(10)')).toBe(1);
    expect(calc('=SIGN(4-4)')).toBe(0);
    expect(calc('=SIGN(-0.00001)')).toBe(-1);
  });

  it('raises to powers and takes roots, exponentials and logarithms', () => {
    const { calc, near } = mathSheet();
    expect(calc('=POWER(5,2)')).toBe(25);
    near('=POWER(98.6,3.2)', 2401077.2220695773);
    near('=POWER(4,5/4)', 5.656854249492381);
    expect(calc('=POWER(0,0)')).toBe(err('#NUM!'));
    expect(calc('=POWER(0,-1)')).toBe(err('#DIV/0!'));
    expect(calc('=POWER(-8,0.5)')).toBe(err('#NUM!'));
    expect(calc('=SQRT(16)')).toBe(4);
    expect(calc('=SQRT(-16)')).toBe(err('#NUM!'));
    near('=SQRTPI(1)', 1.772453850905516);
    near('=SQRTPI(2)', 2.5066282746310002);
    near('=EXP(1)', Math.E);
    near('=LN(86)', 4.454347296253507);
    expect(calc('=LN(EXP(3))')).toBe(3);
    expect(calc('=LN(0)')).toBe(err('#NUM!'));
    expect(calc('=LOG(10)')).toBe(1);
    expect(calc('=LOG(8,2)')).toBe(3);
    expect(calc('=LOG(125,5)')).toBe(3);
    near('=LOG(86,2.7182818)', 4.4543473429, 1e-9);
    near('=LOG10(86)', 1.934498451243568);
    expect(calc('=LOG10(10^5)')).toBe(5);
    expect(calc('=LOG(-1)')).toBe(err('#NUM!'));
    expect(calc('=LOG(10,1)')).toBe(err('#DIV/0!'));
    expect(calc('=EXP(1000)')).toBe(err('#NUM!'));
  });
});

describe('combinatorics', () => {
  it('gives factorials', () => {
    const { calc } = mathSheet();
    expect(calc('=FACT(5)')).toBe(120);
    expect(calc('=FACT(1.9)')).toBe(1);
    expect(calc('=FACT(0)')).toBe(1);
    expect(calc('=FACT(20)')).toBe(2432902008176640000);
    expect(calc('=FACT(-1)')).toBe(err('#NUM!'));
    expect(calc('=FACT(171)')).toBe(err('#NUM!'));
    expect(calc('=FACTDOUBLE(6)')).toBe(48);
    expect(calc('=FACTDOUBLE(7)')).toBe(105);
    expect(calc('=FACTDOUBLE(-1)')).toBe(err('#NUM!'));
  });

  it('counts combinations and permutations', () => {
    const { calc } = mathSheet();
    expect(calc('=COMBIN(8,2)')).toBe(28);
    expect(calc('=COMBIN(60,30)')).toBe(118264581564861424);
    expect(calc('=COMBIN(2,3)')).toBe(err('#NUM!'));
    expect(calc('=COMBINA(4,3)')).toBe(20);
    expect(calc('=COMBINA(10,3)')).toBe(220);
    expect(calc('=PERMUT(100,3)')).toBe(970200);
    expect(calc('=PERMUT(3,2)')).toBe(6);
    expect(calc('=PERMUT(2,3)')).toBe(err('#NUM!'));
    expect(calc('=PERMUTATIONA(3,2)')).toBe(9);
    expect(calc('=PERMUTATIONA(2,2)')).toBe(4);
    expect(calc('=MULTINOMIAL(2,3,4)')).toBe(1260);
    expect(calc('=MULTINOMIAL(-1)')).toBe(err('#NUM!'));
  });

  it('finds greatest common divisors and least common multiples', () => {
    const { calc } = mathSheet({ B1: 24, B2: 36, B3: 'x' });
    expect(calc('=GCD(5,2)')).toBe(1);
    expect(calc('=GCD(24,36)')).toBe(12);
    expect(calc('=GCD(B1:B3)')).toBe(12);
    expect(calc('=GCD(5,0)')).toBe(5);
    expect(calc('=GCD(-1,2)')).toBe(err('#NUM!'));
    expect(calc('=LCM(5,2)')).toBe(10);
    expect(calc('=LCM(24.9,36)')).toBe(72);
    expect(calc('=LCM(3,0)')).toBe(0);
  });
});

describe('series and random numbers', () => {
  it('sums power series', () => {
    const { calc, near } = mathSheet();
    const x = Math.PI / 4;
    near(
      '=SERIESSUM(PI()/4,0,2,{1,-0.5,0.041666666666666664,-0.001388888888888889})',
      1 - x ** 2 / 2 + x ** 4 / 24 - x ** 6 / 720,
    );
    expect(calc('=SERIESSUM(2,1,1,{1,"a"})')).toBe(err('#VALUE!'));
  });

  it('draws random numbers', () => {
    const { calc, rows } = mathSheet();
    expect(calc('=RANDBETWEEN(1,100)')).toBe(51);
    expect(calc('=RANDBETWEEN(1.5,1.7)')).toBe(err('#NUM!'));
    expect(rows('=RANDARRAY(2,2)')).toEqual([
      [0.5, 0.5],
      [0.5, 0.5],
    ]);
    expect(calc('=RANDARRAY(1,1,1,10,TRUE)')).toBe(6);
    expect(calc('=RANDARRAY(1,1,5,1)')).toBe(err('#VALUE!'));
    expect(calc('=RANDARRAY(0)')).toBe(err('#CALC!'));
  });
});

describe('conditional sums', () => {
  it('gives an error in a matching cell of the sum range', () => {
    const { calc } = mathSheet({ B1: 'a', B2: 'b', B3: 'a', C1: 1, C2: err('#N/A'), C3: 3 });
    expect(calc('=SUMIF(B1:B3,"a",C1:C3)')).toBe(4);
    expect(calc('=SUMIF(B1:B3,"b",C1:C3)')).toBe(err('#N/A'));
  });
});

describe('sums by several criteria', () => {
  const sales = () => {
    const sheet = mathSheet();
    sheet.column('A2', [5, 4, 15, 3, 22, 12, 10, 33]);
    sheet.column('B2', ['Apples', 'Apples', 'Artichokes', 'Artichokes', 'Bananas', 'Bananas']);
    sheet.column('B8', ['Carrots', 'Carrots']);
    sheet.column('C2', ['Tom', 'Sarah', 'Tom', 'Sarah', 'Tom', 'Sarah', 'Tom', 'Sarah']);
    return sheet;
  };

  it('sums where every criterion holds', () => {
    const { calc } = sales();
    expect(calc('=SUMIFS(A2:A9,B2:B9,"=A*",C2:C9,"Tom")')).toBe(20);
    expect(calc('=SUMIFS(A2:A9,B2:B9,"<>Bananas",C2:C9,"Tom")')).toBe(30);
    expect(calc('=SUMIFS(A2:A9,C2:C9,"Nobody")')).toBe(0);
  });

  it('needs ranges of one size and whole pairs', () => {
    const { calc } = sales();
    expect(calc('=SUMIFS(A2:A9,B2:B8,"Apples")')).toBe(err('#VALUE!'));
    expect(calc('=SUMIFS(A2:A9,B2:B9,"Apples",C2:C9)')).toBe(err('#VALUE!'));
  });
});
