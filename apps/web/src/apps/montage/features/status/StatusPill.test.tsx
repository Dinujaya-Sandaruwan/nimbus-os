import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createProject } from '../../shared/model/create';
import { createMontageStore, MontageContext } from '../../shared/store/store';
import { StatusPill } from './StatusPill';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('StatusPill', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  const mount = () => {
    const store = createMontageStore(createProject(), null, 'Untitled');
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    act(() => {
      root.render(
        <MontageContext.Provider value={store}>
          <StatusPill />
        </MontageContext.Provider>,
      );
    });
    const set = (status: string | null) => {
      act(() => {
        store.getState().set({ status });
      });
    };
    const tick = (ms: number) => {
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    };
    return { host, set, tick, store };
  };

  it('shows a running job after a delay, then says how it ended and goes', () => {
    const { host, set, tick } = mount();
    set('Saving a.montage…');
    expect(host.textContent).toBe('');
    tick(150);
    expect(host.textContent).toBe('Saving a.montage…');
    set('Saved a.montage.');
    expect(host.textContent).toBe('Saved a.montage.');
    tick(2100);
    expect(host.textContent).toBe('');
  });

  it('shows a notice at once for a few seconds, and a new one even with the same words', () => {
    const { host, tick, store } = mount();
    act(() => {
      store.getState().set({ notice: { text: 'Heads up' } });
    });
    expect(host.textContent).toBe('Heads up');
    tick(6100);
    expect(host.textContent).toBe('');
    act(() => {
      store.getState().set({ notice: { text: 'Heads up' } });
    });
    expect(host.textContent).toBe('Heads up');
  });

  it('never flashes for a job that ends at once, and ignores quiet notes', () => {
    const { host, set, tick } = mount();
    set('Auto-saved Cut.');
    tick(200);
    expect(host.textContent).toBe('');
    set('Importing…');
    set(null);
    tick(500);
    expect(host.textContent).toBe('');
  });
});
