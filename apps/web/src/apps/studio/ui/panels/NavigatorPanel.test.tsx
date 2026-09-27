import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createDocument } from '../../engine/document';
import { createStudioStore, StudioContext } from '../../state/store';
import type { ToolApi } from '../../tools/types';
import { centreOn, sliderToZoom, visibleRect, zoomToSlider } from './navigator';
import { NavigatorPanel } from './NavigatorPanel';

const VIEWPORT = { width: 100, height: 100 };

function setup(zoom: number) {
  const store = createStudioStore(createDocument(200, 100), null, 'Untitled');
  store.getState().setView({ zoom, x: 0, y: 0 });
  const api: ToolApi = { store, windowId: 'w', viewport: () => VIEWPORT };
  render(
    <StudioContext.Provider value={store}>
      <NavigatorPanel api={api} />
    </StudioContext.Provider>,
  );
  return store;
}

beforeAll(() => {
  // jsdom has no pointer capture.
  Element.prototype.setPointerCapture = vi.fn();
});
afterEach(cleanup);

describe('navigator geometry', () => {
  it('clips the visible area to the image', () => {
    expect(visibleRect({ zoom: 2, x: -50, y: 20 }, VIEWPORT, { width: 200, height: 100 })).toEqual({
      x: 25,
      y: 0,
      width: 50,
      height: 40,
    });
  });

  it('centres the view on an image point', () => {
    expect(centreOn({ zoom: 2, x: 0, y: 0 }, VIEWPORT, 30, 40)).toEqual({
      zoom: 2,
      x: -10,
      y: -30,
    });
  });

  it('maps zoom to the slider by doublings', () => {
    expect(zoomToSlider(4)).toBe(2);
    expect(sliderToZoom(-1)).toBe(0.5);
  });
});

describe('NavigatorPanel', () => {
  it('outlines the visible area only when part of the image is hidden', () => {
    setup(0.25);
    expect(screen.queryByTestId('navigator-view')).toBeNull();
    cleanup();
    setup(2);
    expect(screen.getByTestId('navigator-view')).toBeTruthy();
  });

  it('pans to where the thumbnail is pressed', () => {
    const store = setup(2);
    // The 200×100 image fits the 240×150 box at 1.2×.
    fireEvent.pointerDown(screen.getByLabelText('Navigator'), {
      clientX: 120,
      clientY: 60,
      pointerId: 1,
    });
    expect(store.getState().view).toEqual({ zoom: 2, x: 50 - 200, y: 50 - 100 });
  });

  it('zooms to a typed percentage', () => {
    const store = setup(1);
    const field = screen.getByRole('textbox', { name: 'Zoom level' });
    fireEvent.change(field, { target: { value: '300%' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(store.getState().view.zoom).toBe(3);
  });
});
