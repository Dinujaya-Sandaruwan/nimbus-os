import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VALUES_FIELD, type PivotTable } from '../../../shared/model/pivot';
import { salesCache, salesTable, sumOf } from '../testData';
import { PivotFieldsPane } from './PivotFieldsPane';

afterEach(cleanup);

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    disconnect = vi.fn();
  },
);

/** Waits for work started by a click, slow on a loaded test machine. */
const settle = (check: () => void) => waitFor(check, { timeout: 5000 });

const dataTransfer = { setData: vi.fn(), effectAllowed: '' };

/** The draggable element holding a control. */
function draggableOf(element: HTMLElement): Element {
  const found = element.closest('[draggable]');
  if (!found) throw new Error('not draggable');
  return found;
}

function Harness({
  start,
  onTable,
  onValueFieldSettings = vi.fn(),
}: {
  start: PivotTable;
  onTable: (table: PivotTable) => void;
  onValueFieldSettings?: (index: number) => void;
}) {
  const [table, setTable] = useState(start);
  return (
    <PivotFieldsPane
      cache={salesCache()}
      table={table}
      onChange={(next) => {
        setTable(next);
        onTable(next);
      }}
      onFieldSettings={vi.fn()}
      onValueFieldSettings={onValueFieldSettings}
      onClose={vi.fn()}
    />
  );
}

const chips = (area: string) =>
  within(screen.getByRole('list', { name: area }))
    .queryAllByRole('button')
    .map((b) => b.textContent);

describe('PivotFieldsPane', () => {
  it('ticks text fields into Rows and numbers into Values', async () => {
    const onTable = vi.fn();
    render(<Harness start={salesTable()} onTable={onTable} />);
    fireEvent.click(screen.getByLabelText('Region'));
    await settle(() => {
      expect(chips('Rows')).toEqual(['Region']);
    });
    fireEvent.click(screen.getByLabelText('Sales'));
    await settle(() => {
      expect(chips('Values')).toEqual(['Sum of Sales']);
    });
    fireEvent.click(screen.getByLabelText('Region'));
    await settle(() => {
      expect(chips('Rows')).toEqual([]);
    });
  });

  it('finds fields by search', () => {
    render(<Harness start={salesTable()} onTable={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'pro' } });
    expect(
      within(screen.getByRole('group', { name: 'Fields' })).getAllByRole('checkbox'),
    ).toHaveLength(1);
  });

  it('moves chips with their menu, and opens Value Field Settings', async () => {
    const onTable = vi.fn();
    const onValueFieldSettings = vi.fn();
    render(
      <Harness
        start={salesTable({ rows: [0, 1], data: [sumOf(3, 'Sum of Sales')] })}
        onTable={onTable}
        onValueFieldSettings={onValueFieldSettings}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Product' }));
    expect(screen.getByRole('menuitem', { name: 'Move Down' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to Column Labels' }));
    await settle(() => {
      expect(chips('Columns')).toEqual(['Product']);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sum of Sales' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Value Field Settings…' }));
    expect(onValueFieldSettings).toHaveBeenCalledWith(0);
  });

  it('drags fields into areas and chips between them', async () => {
    const onTable = vi.fn();
    render(<Harness start={salesTable({ rows: [0] })} onTable={onTable} />);
    fireEvent.dragStart(draggableOf(screen.getByLabelText('Qty')), { dataTransfer });
    fireEvent.drop(screen.getByRole('list', { name: 'Values' }));
    await settle(() => {
      expect(chips('Values')).toEqual(['Sum of Qty']);
    });
    fireEvent.dragStart(draggableOf(screen.getByRole('button', { name: 'Region' })), {
      dataTransfer,
    });
    fireEvent.drop(screen.getByRole('list', { name: 'Filters' }));
    await settle(() => {
      expect(chips('Filters')).toEqual(['Region']);
    });
    expect(onTable).toHaveBeenLastCalledWith(expect.objectContaining({ rows: [], pages: [0] }));
  });

  it('holds changes until Update with Defer Layout Update', async () => {
    const onTable = vi.fn();
    render(
      <Harness
        start={salesTable({
          data: [sumOf(3, 'Sum of Sales'), sumOf(4, 'Sum of Qty')],
          cols: [VALUES_FIELD],
        })}
        onTable={onTable}
      />,
    );
    expect(chips('Columns')).toEqual(['Σ Values']);
    fireEvent.click(screen.getByLabelText('Defer Layout Update'));
    fireEvent.click(screen.getByLabelText('Product'));
    expect(chips('Rows')).toEqual(['Product']);
    expect(onTable).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    await settle(() => {
      expect(onTable).toHaveBeenCalledWith(expect.objectContaining({ rows: [1] }));
    });
  });
});
