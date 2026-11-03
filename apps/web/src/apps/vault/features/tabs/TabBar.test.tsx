import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DocumentStore } from '../../shared/data/DocumentStore';
import { FakeIo } from '../../shared/data/fake-io';

import { TabBar } from './TabBar';
import { NO_TABS, openGraph, openNote } from './tabs';

afterEach(cleanup);

function setup() {
  const io = new FakeIo({ '/v/a.md': 'a', '/v/b.md': 'b' });
  const store = new DocumentStore('/v', io);
  const state = openGraph(openNote(openNote(NO_TABS, 'a.md'), 'b.md', { newTab: true }));
  const onActivate = vi.fn();
  const onClose = vi.fn();
  render(<TabBar state={state} store={store} onActivate={onActivate} onClose={onClose} />);
  return { store, state, onActivate, onClose };
}

describe('TabBar', () => {
  it('shows each tab, and the one in front', async () => {
    setup();
    expect(await screen.findByRole('tab', { name: 'a' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'b' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Graph' })).toHaveAttribute('aria-selected', 'true');
    await act(() => Promise.resolve());
  });

  it('tells apart activating a tab from closing it', async () => {
    const { state, onActivate, onClose } = setup();
    fireEvent.click(screen.getByRole('tab', { name: 'a' }));
    expect(onActivate).toHaveBeenCalledWith(state.tabs[0]!.id);
    expect(onClose).not.toHaveBeenCalled();
    onActivate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Close a' }));
    expect(onClose).toHaveBeenCalledWith(state.tabs[0]!.id);
    expect(onActivate).not.toHaveBeenCalled();
    await act(() => Promise.resolve());
  });

  it('marks a note not saved yet', async () => {
    const { store } = setup();
    await act(() => store.open('a.md'));
    act(() => store.edit('a.md', 'changed'));
    expect(screen.getByRole('tab', { name: 'a, not saved yet' })).toBeInTheDocument();
    store.dispose();
  });
});
