import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PivotTable } from '../../../shared/model/pivot';
import { salesCache, salesTable } from '../testData';
import { RecommendedPivotsDialog } from './RecommendedPivotsDialog';

afterEach(cleanup);

const settle = (check: () => void) => waitFor(check, { timeout: 5000 });

describe('RecommendedPivotsDialog', () => {
  it('previews a suggestion and lays it on the table on OK', async () => {
    const onOk = vi.fn<(table: PivotTable) => void>();
    render(
      <RecommendedPivotsDialog
        cache={salesCache()}
        table={salesTable({})}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    const options = screen.getAllByRole('option');
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('table', { name: 'Preview' }).textContent).toContain('Grand Total');
    fireEvent.click(screen.getByRole('option', { name: 'Count of Region by Region' }));
    expect(screen.getByRole('table', { name: 'Preview' }).textContent).toContain('Count of Region');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalled();
    });
    const table = onOk.mock.calls[0]?.[0];
    expect(table?.rows).toEqual([0]);
    expect(table?.data.map((d) => d.name)).toEqual(['Count of Region']);
  });

  it('says so when nothing can be suggested', () => {
    const cache = { ...salesCache(), records: [] };
    render(
      <RecommendedPivotsDialog
        cache={cache}
        table={salesTable({})}
        onOk={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('recommended');
  });
});
