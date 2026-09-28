import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createBin, createProject } from '../../shared/model/create';
import type { Project } from '../../shared/model/types';
import { createMontageStore, MontageContext } from '../../shared/store/store';
import { HistoryPanel } from './HistoryPanel';

function setup() {
  const store = createMontageStore(createProject(), null, 'Trailer');
  render(
    <MontageContext.Provider value={store}>
      <HistoryPanel />
    </MontageContext.Provider>,
  );
  return store;
}

function withBin(project: Project): Project {
  const bin = createBin('Footage');
  return { ...project, items: { ...project.items, [bin.id]: bin } };
}

beforeAll(() => {
  // jsdom has no layout, so no scrolling either.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('HistoryPanel', () => {
  it('lists each step after the opening state', () => {
    const store = setup();
    act(() => {
      const { project, commit } = store.getState();
      commit('New Bin', withBin(project));
    });
    const steps = screen.getAllByRole('button');
    expect(steps.map((s) => s.textContent)).toEqual(['Trailer (Open)', 'New Bin']);
    expect(steps[1]?.getAttribute('aria-current')).toBe('step');
  });

  it('goes back to a clicked step and keeps later ones redoable', () => {
    const store = setup();
    act(() => {
      const { project, commit } = store.getState();
      commit('New Bin', withBin(project));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Trailer (Open)' }));
    expect(Object.keys(store.getState().project.items)).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'New Bin' }).hasAttribute('data-undone')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'New Bin' }));
    expect(Object.keys(store.getState().project.items)).toHaveLength(1);
  });
});
