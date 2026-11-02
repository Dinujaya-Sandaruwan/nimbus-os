import { describe, expect, it } from 'vitest';

import { Engine } from '../../../shared/engine/engine';
import { parseA1 } from '../../../shared/model/address';
import type { Workbook } from '../../../shared/model/workbook';
import { TEMPLATES, templateById } from '.';

const TODAY = new Date(2026, 9, 2);

function valueAt(workbook: Workbook, ref: string) {
  const engine = new Engine(workbook);
  engine.calculateFull();
  const at = parseA1(ref);
  if (!at) throw new Error(ref);
  return engine.getValue(workbook.activeSheet, at.top, at.left);
}

function built(id: string): Workbook {
  const template = templateById(id);
  if (!template) throw new Error(id);
  return template.build(TODAY);
}

describe('templates', () => {
  it('builds every template into a workbook with something in it', () => {
    for (const template of TEMPLATES) {
      const workbook = template.build(TODAY);
      expect(workbook.sheets[0]?.cells.size, template.id).toBeGreaterThan(0);
    }
  });

  it('finds a template by its id', () => {
    expect(templateById('invoice')?.name).toBe('Invoice');
    expect(templateById('nope')).toBeUndefined();
  });

  it("totals the budget's income and works out the balance", () => {
    const budget = built('budget');
    expect(valueAt(budget, 'C8')).toBe(4950);
    expect(valueAt(budget, 'C21')).toBe(4950 - 3775);
  });

  it("totals the invoice's lines with tax", () => {
    const invoice = built('invoice');
    expect(valueAt(invoice, 'E26')).toBe(1387);
    expect(valueAt(invoice, 'E29')).toBeCloseTo(1387 + 110.96);
  });

  it('pays a loan off in its last scheduled payment', () => {
    const loan = built('loan');
    expect(valueAt(loan, 'H4')).toBeCloseTo(477.53, 2);
    expect(valueAt(loan, 'B71')).toBe(60);
    expect(valueAt(loan, 'B72')).toBe('');
    expect(Math.abs(valueAt(loan, 'H71') as number)).toBeLessThan(1);
  });

  it("lays out the calendar's year starting each month on its weekday", () => {
    const calendar = built('calendar');
    // 1 January 2026 is a Thursday, the fifth column of January's block.
    expect(valueAt(calendar, 'F6')).toBe(1);
    expect(calendar.sheets[0]?.name).toBe('2026');
  });
});
