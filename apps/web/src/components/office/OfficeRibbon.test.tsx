import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { OfficeRibbon, type TabDef } from './OfficeRibbon';

afterEach(cleanup);

const window = { id: 'test' } as WindowHandle;

const TABS: TabDef[] = [
  { id: 'home', label: 'Home', content: <button type="button">Bold</button>, keyTip: 'H' },
  { id: 'insert', label: 'Insert', content: <button type="button">Table</button> },
];

function Harness({ onPeekDone }: { onPeekDone?: () => void }) {
  const [tab, setTab] = useState('home');
  const [collapsed, setCollapsed] = useState(false);
  return (
    <WindowContext.Provider value={window}>
      <OfficeRibbon
        tabs={TABS}
        tab={tab}
        onSelect={setTab}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        onPeekDone={onPeekDone}
      />
    </WindowContext.Provider>
  );
}

describe('OfficeRibbon', () => {
  it("shows the selected tab's groups", () => {
    render(<Harness />);
    expect(screen.getByRole('tabpanel', { name: 'Home' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Home' }).getAttribute('data-keytip')).toBe('H');
    fireEvent.click(screen.getByRole('tab', { name: 'Insert' }));
    expect(screen.getByRole('tabpanel', { name: 'Insert' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Insert' }).getAttribute('aria-selected')).toBe('true');
  });

  it('scrolls a selected tab into a narrow tab row, and the row with the wheel', () => {
    render(<Harness />);
    const list = screen.getByRole('tablist');
    const insert = screen.getByRole('tab', { name: 'Insert' });
    list.getBoundingClientRect = () => ({ left: 0, right: 100 }) as DOMRect;
    insert.getBoundingClientRect = () => ({ left: 90, right: 160 }) as DOMRect;
    fireEvent.click(insert);
    expect(list.scrollLeft).toBe(60);
    fireEvent.wheel(list, { deltaY: 15 });
    expect(list.scrollLeft).toBe(75);
  });

  it('collapses to its tabs and drops a tab down over the page until clicked', () => {
    const onPeekDone = vi.fn();
    render(<Harness onPeekDone={onPeekDone} />);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse the ribbon' }));
    expect(screen.queryByRole('tabpanel')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Insert' }));
    const panel = screen.getByRole('tabpanel', { name: 'Insert' });
    expect(panel.hasAttribute('data-peek')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(onPeekDone).toHaveBeenCalledOnce();

    fireEvent.doubleClick(screen.getByRole('tab', { name: 'Insert' }));
    expect(screen.getByRole('tabpanel', { name: 'Insert' }).hasAttribute('data-peek')).toBe(false);
  });
});
