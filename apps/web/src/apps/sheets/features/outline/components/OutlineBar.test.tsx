import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { OutlineGroup } from '../logic/group';

import { OutlineBar, outlineBarSize } from './OutlineBar';

afterEach(cleanup);

const groups: OutlineGroup[] = [
  { level: 1, start: 1, end: 6, summary: 7, collapsed: false },
  { level: 2, start: 2, end: 3, summary: 4, collapsed: true },
];

function draw(depth = 2) {
  const onLevel = vi.fn();
  const onToggle = vi.fn();
  render(
    <OutlineBar
      axis="rows"
      depth={depth}
      groups={groups}
      length={400}
      headerSize={20}
      place={(index) => ({ offset: index * 20, size: 20 })}
      onLevel={onLevel}
      onToggle={onToggle}
    />,
  );
  return { onLevel, onToggle };
}

describe('OutlineBar', () => {
  it('offers a level button for each level and one more', () => {
    const { onLevel } = draw();
    const buttons = screen.getAllByRole('button', { name: /^Show level/ });
    expect(buttons.map((button) => button.textContent)).toEqual(['1', '2', '3']);
    fireEvent.click(screen.getByRole('button', { name: 'Show level 2 rows' }));
    expect(onLevel).toHaveBeenCalledWith(2);
  });

  it('puts − on open groups and + on collapsed ones at their summaries', () => {
    const { onToggle } = draw();
    const open = screen.getByRole('button', { name: 'Hide detail of rows 2 to 7' });
    const shut = screen.getByRole('button', { name: 'Show detail of rows 3 to 4' });
    expect(open.textContent).toBe('−');
    expect(shut.textContent).toBe('+');
    expect(shut.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(shut);
    expect(onToggle).toHaveBeenCalledWith(groups[1]);
  });

  it('takes no room without an outline', () => {
    draw(0);
    expect(screen.queryByRole('group')).toBeNull();
    expect(outlineBarSize(0)).toBe(0);
    expect(outlineBarSize(2)).toBeGreaterThan(outlineBarSize(1));
  });
});
