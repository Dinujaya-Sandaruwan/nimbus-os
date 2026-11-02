import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuEntry } from '@/shell/menu/types';
import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';
import { Sheets } from '../SheetsApp';

afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  const window = { id: 'test', setTitle: () => undefined } as unknown as WindowHandle;
  render(
    <WindowContext.Provider value={window}>
      <Sheets store={store} />
    </WindowContext.Provider>,
  );
  return store;
}

/** Runs an item off the open menu, or a submenu's. */
function run(entries: readonly MenuEntry[], label: string): void {
  for (const entry of entries) {
    if (!isAction(entry)) continue;
    if (entry.label === label) {
      act(() => entry.onSelect?.());
      return;
    }
    if (entry.submenu?.some((each) => isAction(each) && each.label === label)) {
      run(entry.submenu, label);
      return;
    }
  }
  throw new Error(`No ${label}`);
}

const pick = (label: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Format' }));
  run(useContextMenu.getState().menu?.entries ?? [], label);
};

describe('Home > Format', () => {
  it('hides the selected rows through Hide & Unhide', () => {
    const store = setup();
    act(() => store.getState().select(rangeSelection({ top: 2, left: 0, bottom: 3, right: 0 })));
    pick('Hide Rows');
    expect(activeSheetOf(store.getState()).hiddenRows.has(2)).toBe(true);
    expect(activeSheetOf(store.getState()).hiddenRows.has(3)).toBe(true);
  });

  it('opens Column Width from the menu', () => {
    setup();
    pick('Column Width...');
    expect(screen.getByRole('dialog', { name: 'Column Width' })).toBeTruthy();
  });

  it('starts renaming the sheet on its tab', () => {
    setup();
    pick('Rename Sheet');
    expect(screen.getByDisplayValue('Sheet1')).toBeTruthy();
  });

  it('toggles Lock Cell on the selection', () => {
    const store = setup();
    pick('Lock Cell');
    const state = store.getState();
    const cell = activeSheetOf(state).cells.get(0)?.get(0);
    expect(cell?.style).toBeGreaterThan(0);
  });
});
