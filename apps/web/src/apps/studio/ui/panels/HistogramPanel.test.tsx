import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDocument, createPixelLayer } from '../../engine/document';
import { addLayer } from '../../engine/layer-tree';
import { createPixels } from '../../engine/pixels';
import { createStudioStore, StudioContext } from '../../state/store';
import { HistogramPanel } from './HistogramPanel';

function setup() {
  const store = createStudioStore(createDocument(4, 4), null, 'Untitled');
  render(
    <StudioContext.Provider value={store}>
      <HistogramPanel />
    </StudioContext.Provider>,
  );
  act(() => {
    vi.advanceTimersByTime(250);
  });
  return store;
}

const stat = (name: string) => screen.getByText(name).nextElementSibling?.textContent;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('HistogramPanel', () => {
  it('reports the statistics of the whole image', () => {
    setup();
    expect(stat('Mean')).toBe('255.00');
    expect(stat('Median')).toBe('255');
    expect(stat('Pixels')).toBe('16');
  });

  it('counts only the selected layer when asked', () => {
    const store = setup();
    act(() => {
      const { doc, commit } = store.getState();
      commit('New Layer', addLayer(doc, createPixelLayer('Empty', createPixels(4, 4))));
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Source' }), {
      target: { value: 'layer' },
    });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(stat('Pixels')).toBe('0');
  });
});
