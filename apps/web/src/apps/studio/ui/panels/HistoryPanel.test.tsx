import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createDocument } from '../../engine/document';
import { createStudioStore, StudioContext } from '../../state/store';
import { HistoryPanel } from './HistoryPanel';

function setup() {
  const store = createStudioStore(createDocument(4, 4), null, 'Sketch');
  render(
    <StudioContext.Provider value={store}>
      <HistoryPanel />
    </StudioContext.Provider>,
  );
  return store;
}

beforeAll(() => {
  // jsdom has no layout, so no scrolling either.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('HistoryPanel', () => {
  it('lists each step after the opening snapshot', () => {
    const store = setup();
    act(() => {
      const { doc, commit } = store.getState();
      commit('Hide Layer', { ...doc, width: 5 });
    });
    const steps = screen.getAllByRole('button');
    expect(steps.map((s) => s.textContent)).toEqual(['Sketch (Open)', 'Hide Layer']);
    expect(steps[1]?.getAttribute('aria-current')).toBe('step');
  });

  it('goes back to a clicked step and keeps later ones redoable', () => {
    const store = setup();
    act(() => {
      const { doc, commit } = store.getState();
      commit('Resize', { ...doc, width: 5 });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sketch (Open)' }));
    expect(store.getState().doc.width).toBe(4);
    expect(screen.getByRole('button', { name: 'Resize' }).hasAttribute('data-undone')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Resize' }));
    expect(store.getState().doc.width).toBe(5);
  });
});
