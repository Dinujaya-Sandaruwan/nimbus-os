import { describe, expect, it } from 'vitest';

import { createPivotTable } from './pivot';

describe('createPivotTable', () => {
  it('starts empty, in compact form with grand totals and Light 16', () => {
    const table = createPivotTable('PivotTable1', 1, { row: 2, col: 0 }, 3);
    expect(table.fields).toHaveLength(3);
    expect(table.fields[0]).toMatchObject({ layout: 'compact', subtotals: 'automatic' });
    expect(table).toMatchObject({ rows: [], cols: [], data: [], rowGrandTotals: true });
    expect(table.style.name).toBe('PivotStyleLight16');
    expect(table.options.rowHeaderCaption).toBe('Row Labels');
  });
});
