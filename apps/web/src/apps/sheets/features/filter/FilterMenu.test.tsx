import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { FilterCriteria } from '../../shared/model/filter';

import type { Checklist } from './checklist';
import { fitTop } from './fitTop';
import { FilterMenu, type FilterMenuProps } from './FilterMenu';

afterEach(cleanup);

const names: Checklist = {
  kind: 'text',
  values: ['Ann', 'Bob', 'Cy'].map((text) => ({ text, value: text })),
  dates: [],
  blanks: true,
};

function open(overrides: Partial<FilterMenuProps> = {}) {
  const props: FilterMenuProps = {
    position: { x: 0, y: 0 },
    column: 'Name',
    checklist: names,
    colors: { cell: [], font: [], icons: [] },
    onSort: vi.fn(),
    onFilter: vi.fn<(criteria: FilterCriteria | undefined) => unknown>(),
    onCustom: vi.fn(),
    onTop10: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<FilterMenu {...props} />);
  return props;
}

const item = (name: string) => screen.getByRole('menuitemcheckbox', { name });
const ok = () => screen.getByRole('button', { name: 'OK' });

describe('FilterMenu', () => {
  it('names its sorts by the column kind and sorts', () => {
    const props = open();
    fireEvent.click(item('Sort Z to A'));
    expect(props.onSort).toHaveBeenCalledWith({ by: 'value', descending: true });
    expect(item('Clear Filter From "Name"')).toHaveProperty('disabled', true);
    expect(screen.getByRole('menuitem', { name: /Sort by Color/ })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('filters by the ticked values and needs one ticked', () => {
    const props = open();
    fireEvent.click(screen.getByLabelText('Bob'));
    fireEvent.click(screen.getByLabelText('(Blanks)'));
    fireEvent.click(ok());
    expect(props.onFilter).toHaveBeenCalledWith({
      kind: 'values',
      values: ['Ann', 'Cy'],
      blank: false,
      dates: [],
    });
    // Part-ticked (Select All) ticks everything first, then clears it.
    fireEvent.click(screen.getByLabelText('(Select All)'));
    fireEvent.click(screen.getByLabelText('(Select All)'));
    expect(ok()).toHaveProperty('disabled', true);
  });

  it('closes without filtering when nothing changed', () => {
    const props = open();
    fireEvent.click(ok());
    expect(props.onFilter).not.toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalled();
  });

  it('filters to what a search finds, or adds it to the filter', () => {
    const props = open({ criteria: { kind: 'values', values: ['Cy'], blank: false, dates: [] } });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'b' } });
    expect(screen.getByLabelText('(Select All Search Results)')).toBeTruthy();
    expect(screen.queryByLabelText('Ann')).toBeNull();
    fireEvent.click(screen.getByLabelText('Add current selection to filter'));
    fireEvent.click(ok());
    expect(props.onFilter).toHaveBeenCalledWith(expect.objectContaining({ values: ['Bob', 'Cy'] }));
  });

  it('opens Custom AutoFilter and Top 10 from the filters submenu', () => {
    const props = open({ checklist: { ...names, kind: 'number' } });
    fireEvent.click(screen.getByRole('menuitem', { name: /Number Filters/ }));
    fireEvent.click(item('Between…'));
    expect(props.onCustom).toHaveBeenCalledWith('between');
    fireEvent.click(item('Top 10…'));
    expect(props.onTop10).toHaveBeenCalled();
  });

  it('keeps a slow filter spinning on its item and ignores repeats', () => {
    const onFilter = vi.fn(() => new Promise(vi.fn()));
    open({ checklist: { ...names, kind: 'number' }, onFilter });
    fireEvent.click(screen.getByRole('menuitem', { name: /Number Filters/ }));
    fireEvent.click(item('Above Average'));
    fireEvent.click(item('Below Average'));
    expect(onFilter).toHaveBeenCalledTimes(1);
    expect(onFilter).toHaveBeenCalledWith({ kind: 'dynamic', type: 'aboveAverage' });
    expect(item('Above Average').getAttribute('aria-busy')).toBe('true');
  });

  it('lists dates as a tree and filters by colour', () => {
    const props = open({
      checklist: {
        kind: 'date',
        values: [],
        dates: [{ year: 2026, months: [{ month: 3, days: [4, 9] }] }],
        blanks: false,
      },
      colors: { cell: ['#ff0000', null], font: [], icons: [] },
      criteria: { kind: 'color', cellColor: true, color: '#FF0000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Expand 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Expand March 2026' }));
    expect(screen.getByLabelText('09')).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: /Filter by Color/ }));
    expect(item('Red').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(item('No Fill'));
    expect(props.onFilter).toHaveBeenCalledWith({ kind: 'color', cellColor: true, color: null });
  });

  it('closes on Escape, a submenu first', () => {
    const props = open();
    fireEvent.click(screen.getByRole('menuitem', { name: /Text Filters/ }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'Text Filters' })).toBeNull();
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalled();
  });

  it('stays on the screen when opened low on it', () => {
    expect(fitTop(100, 400, 800)).toBe(100);
    expect(fitTop(700, 400, 800)).toBe(394);
    expect(fitTop(700, 900, 800)).toBe(6);
  });
});
