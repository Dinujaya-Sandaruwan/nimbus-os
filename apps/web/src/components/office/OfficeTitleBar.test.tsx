import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { OfficeTitleBar, QuickButton } from './OfficeTitleBar';

afterEach(cleanup);

const window = { id: 'test' } as WindowHandle;

describe('OfficeTitleBar', () => {
  it('shows the Quick Access Toolbar, the name and whether it is edited', () => {
    const onSave = vi.fn();
    render(
      <WindowContext.Provider value={window}>
        <OfficeTitleBar
          quickAccess={
            <QuickButton label="Save" keys="Mod-s" tip="1" onClick={onSave}>
              S
            </QuickButton>
          }
          name="Book1"
          edited
        >
          <input aria-label="Search" />
        </OfficeTitleBar>
      </WindowContext.Provider>,
    );
    const save = screen.getByRole('button', { name: 'Save' });
    expect(screen.getByRole('toolbar', { name: 'Quick Access Toolbar' }).contains(save)).toBe(true);
    expect(save.title).toBe('Save (Ctrl+S)');
    expect(save.getAttribute('data-keytip')).toBe('1');
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledOnce();
    expect(screen.getByText('Book1')).toBeTruthy();
    expect(screen.getByText('— Edited')).toBeTruthy();
    expect(screen.getByLabelText('Search')).toBeTruthy();
  });
});
