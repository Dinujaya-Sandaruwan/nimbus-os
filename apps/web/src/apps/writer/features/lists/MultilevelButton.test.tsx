import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SelectionList } from '../../shared/editor/lists';
import { headingLevels, outlineLevels } from '../../shared/model/numbering';

import { MULTILEVEL_LIBRARY } from './multilevel';
import { MultilevelLibrary } from './MultilevelButton';

afterEach(cleanup);

function setup(current: SelectionList | null) {
  const props = { onPick: vi.fn(), onCurrent: vi.fn(), onLevel: vi.fn() };
  render(<MultilevelLibrary current={current} {...props} />);
  return props;
}

const pressed = () =>
  screen
    .getAllByRole('button', { pressed: true })
    .map((button) => button.getAttribute('aria-label'));

describe('MultilevelLibrary', () => {
  it('offers None and the library, with None pressed outside a list', () => {
    setup(null);
    expect(screen.queryByText('Current List')).toBeNull();
    expect(screen.getByText('List Library')).toBeTruthy();
    expect(pressed()).toEqual(['None']);
    const tile = screen.getByRole('button', { name: '1) a) i)' });
    expect(tile.textContent).toBe('1)a)i)');
    const headings = screen.getByRole('button', { name: /^1 Heading 1/ });
    expect(headings.textContent).toBe('1Heading 11.1Heading 21.1.1Heading 3');
    expect(screen.getByRole('button', { name: 'Change List Level' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('shows the current list and presses the library list matching it', () => {
    setup({ numId: '1', level: 0, levels: headingLevels() });
    expect(screen.getByText('Current List')).toBeTruthy();
    expect(pressed()).toEqual(['Current List', MULTILEVEL_LIBRARY[4]!.label]);
  });

  it('picks a list, or None to end it', () => {
    const { onPick, onCurrent } = setup({ numId: '1', level: 0, levels: outlineLevels() });
    fireEvent.click(screen.getByRole('button', { name: 'Chapter 1 Heading 1' }));
    expect(onPick).toHaveBeenCalledWith(MULTILEVEL_LIBRARY[6]!.levels);
    fireEvent.click(screen.getByRole('button', { name: 'None' }));
    expect(onPick).toHaveBeenLastCalledWith(null);
    fireEvent.click(screen.getByRole('button', { name: 'Current List' }));
    expect(onCurrent).toHaveBeenCalled();
  });

  it('changes list level in place of the library', () => {
    const { onLevel } = setup({ numId: '1', level: 0, levels: outlineLevels() });
    fireEvent.click(screen.getByRole('button', { name: 'Change List Level' }));
    expect(screen.queryByText('List Library')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Level 3' }));
    expect(onLevel).toHaveBeenCalledWith(2);
  });
});
