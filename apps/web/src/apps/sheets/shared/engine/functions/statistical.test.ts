import { describe, expect, it } from 'vitest';

import { cellError } from '../../model/values';

import { mathSheet } from './mathTestUtils';

const err = cellError;

describe('the A functions', () => {
  it('count logicals and text in ranges', () => {
    const { calc, near, column } = mathSheet();
    column('A2', [10, 7, 9, 2, 'Not available']);
    near('=AVERAGEA(A2:A6)', 5.6);
    expect(calc('=AVERAGE(A2:A6)')).toBe(7);
    column('B1', [0, 0.2, 0.5, 0.4, true]);
    expect(calc('=MAXA(B1:B5)')).toBe(1);
    expect(calc('=MAX(B1:B5)')).toBe(0.5);
    column('C1', [false, 0.2, 0.5, 0.4, 0.8]);
    expect(calc('=MINA(C1:C5)')).toBe(0);
    expect(calc('=MIN(C1:C5)')).toBe(0.2);
    expect(calc('=MAXA(D1:D3)')).toBe(0);
    expect(calc('=AVERAGEA(D1:D3)')).toBe(err('#DIV/0!'));
    expect(calc('=AVERAGEA("x")')).toBe(err('#VALUE!'));
    expect(calc('=AVERAGEA(TRUE,3)')).toBe(2);
  });
});

describe('counting', () => {
  it('counts blank cells, empty text included', () => {
    const { calc } = mathSheet({ B1: 6, B2: '', B4: 4 });
    expect(calc('=COUNTBLANK(B1:B4)')).toBe(2);
    expect(calc('=COUNTBLANK(B1:C4)')).toBe(6);
  });

  it('counts where every criterion holds', () => {
    const { calc, column } = mathSheet();
    column('A2', ['Davidoski', 'Burke', 'Sundaram', 'Levitan']);
    column('B2', ['Yes', 'Yes', 'Yes', 'No']);
    column('C2', ['No', 'Yes', 'Yes', 'Yes']);
    column('D2', ['No', 'No', 'Yes', 'Yes']);
    expect(calc('=COUNTIFS(B2:D2,"=Yes")')).toBe(1);
    expect(calc('=COUNTIFS(B2:B5,"=Yes",C2:C5,"=Yes")')).toBe(2);
    expect(calc('=COUNTIFS(B5:D5,"=Yes",B3:D3,"=Yes")')).toBe(1);
    expect(calc('=COUNTIFS(B2:B5,"",C2:C5,"Yes")')).toBe(0);
    expect(calc('=COUNTIFS(E2:E5,"",F2:F5,"")')).toBe(4);
    expect(calc('=COUNTIFS(B2:B5,"Yes",C2:C4,"Yes")')).toBe(err('#VALUE!'));
  });
});

describe('conditional averages and extremes', () => {
  it('averages where a criterion holds', () => {
    const { calc, column } = mathSheet();
    column('A2', [100000, 200000, 300000, 400000]);
    column('B2', [7000, 14000, 21000, 28000]);
    expect(calc('=AVERAGEIF(B2:B5,"<23000")')).toBe(14000);
    expect(calc('=AVERAGEIF(A2:A5,"<250000")')).toBe(150000);
    expect(calc('=AVERAGEIF(A2:A5,"<95000")')).toBe(err('#DIV/0!'));
    expect(calc('=AVERAGEIF(A2:A5,">250000",B2:B5)')).toBe(24500);
    expect(calc('=AVERAGEIF(A2:A5,">250000",B2)')).toBe(24500);
  });

  it('averages where every criterion holds', () => {
    const { calc, column } = mathSheet();
    column('A2', ['Emilio', 'Julie', 'Hans', 'Frederique']);
    column('B2', [75, 94, 86, 'Incomplete']);
    column('C2', [85, 80, 93, 75]);
    column('D2', [87, 88, 'Incomplete', 75]);
    expect(calc('=AVERAGEIFS(B2:B5,B2:B5,">70",B2:B5,"<90")')).toBe(80.5);
    expect(calc('=AVERAGEIFS(C2:C5,C2:C5,">95")')).toBe(err('#DIV/0!'));
    expect(calc('=AVERAGEIFS(D2:D5,D2:D5,"<>Incomplete",D2:D5,">80")')).toBe(87.5);
  });

  it('finds the largest and smallest where every criterion holds', () => {
    const { calc, column } = mathSheet();
    column('A2', [89, 93, 96, 85, 91, 88]);
    column('B2', [1, 2, 2, 3, 1, 1]);
    column('C2', ['a', 'b', 'a', 'a', 'b', 'b']);
    expect(calc('=MAXIFS(A2:A7,B2:B7,1)')).toBe(91);
    expect(calc('=MINIFS(A2:A7,B2:B7,1)')).toBe(88);
    expect(calc('=MAXIFS(A2:A7,B2:B7,">1",C2:C7,"a")')).toBe(96);
    expect(calc('=MINIFS(A2:A7,B2:B7,9)')).toBe(0);
    expect(calc('=MAXIFS(A2:A7,B2:B6,1)')).toBe(err('#VALUE!'));
  });
});
