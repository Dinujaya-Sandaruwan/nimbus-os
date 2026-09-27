import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createDocument } from '../../engine/document';
import { createStudioStore, StudioContext } from '../../state/store';
import type { ToolApi } from '../../tools/types';
import { LayersPanel } from './LayersPanel';

function setup() {
  const store = createStudioStore(createDocument(4, 4), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  render(
    <StudioContext.Provider value={store}>
      <LayersPanel api={api} />
    </StudioContext.Provider>,
  );
  return store;
}

afterEach(cleanup);

describe('LayersPanel', () => {
  it('adds a layer and makes it active', () => {
    const store = setup();
    fireEvent.click(screen.getByRole('button', { name: 'New layer' }));
    const options = within(screen.getByRole('listbox', { name: 'Layers' })).getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');
    expect(store.getState().doc.layers).toHaveLength(2);
  });

  it('selects the clicked layer', () => {
    const store = setup();
    fireEvent.click(screen.getByRole('button', { name: 'New layer' }));
    fireEvent.click(screen.getByRole('option', { name: 'Background' }));
    expect(store.getState().doc.activeId).toBe(store.getState().doc.layers[0]?.id);
  });

  it('hides a layer from its eye', () => {
    const store = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Hide Background' }));
    expect(store.getState().doc.layers[0]?.visible).toBe(false);
    expect(screen.getByRole('button', { name: 'Show Background' })).toBeTruthy();
  });

  it('sets the active layer’s opacity as typed', () => {
    const store = setup();
    const opacity = screen.getByRole('textbox', { name: 'Opacity' });
    fireEvent.change(opacity, { target: { value: '40' } });
    fireEvent.blur(opacity);
    expect(store.getState().doc.layers[0]?.opacity).toBeCloseTo(0.4);
  });

  it('renames a layer on double-click', () => {
    const store = setup();
    fireEvent.doubleClick(screen.getByText('Background'));
    const input = screen.getByRole('textbox', { name: 'Layer name' });
    fireEvent.change(input, { target: { value: 'Paper' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(store.getState().doc.layers[0]?.name).toBe('Paper');
  });
});
