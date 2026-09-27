import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createDocument } from '../../engine/document';
import { createStudioStore, StudioContext } from '../../state/store';
import { DEFAULT_SWATCHES, useSwatches } from '../../state/swatches';
import type { ToolApi } from '../../tools/types';
import { ColorPanel } from './ColorPanel';
import { spectrumAt } from './color-tracks';
import { SwatchesPanel } from './SwatchesPanel';

function setup(panel: 'color' | 'swatches') {
  const store = createStudioStore(createDocument(4, 4), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  render(
    <StudioContext.Provider value={store}>
      {panel === 'color' ? <ColorPanel api={api} /> : <SwatchesPanel api={api} />}
    </StudioContext.Provider>,
  );
  return store;
}

function type(name: string, value: string) {
  const input = screen.getByRole('textbox', { name });
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

beforeEach(() => useSwatches.setState({ swatches: DEFAULT_SWATCHES, recent: [] }));
afterEach(cleanup);

describe('ColorPanel', () => {
  it('sets the foreground from a typed hex value', () => {
    const store = setup('color');
    type('Hex', 'ff8000');
    expect(store.getState().foreground).toEqual({ r: 255, g: 128, b: 0 });
    expect(useSwatches.getState().recent[0]).toEqual({ r: 255, g: 128, b: 0 });
  });

  it('edits the background once its chip is chosen', () => {
    const store = setup('color');
    fireEvent.click(screen.getByRole('button', { name: 'Edit background colour' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Colour model' }), {
      target: { value: 'rgb' },
    });
    type('G value', '10');
    expect(store.getState().background).toEqual({ r: 255, g: 10, b: 255 });
    expect(store.getState().foreground).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('keeps the hue while brightness passes through black', () => {
    setup('color');
    type('H value', '200');
    type('S value', '100');
    type('B value', '0');
    type('B value', '50');
    expect(screen.getByRole('slider', { name: 'H' }).getAttribute('aria-valuenow')).toBe('200');
  });

  it('opens the Color Picker when the chosen chip is clicked again', () => {
    const store = setup('color');
    fireEvent.click(screen.getByRole('button', { name: 'Edit foreground colour' }));
    expect(store.getState().dialog).toEqual({ kind: 'color', target: 'foreground' });
  });
});

describe('spectrumAt', () => {
  it('runs from white at the top through pure hues to black', () => {
    expect(spectrumAt(0, 0)).toEqual({ h: 0, s: 0, v: 1 });
    expect(spectrumAt(0.5, 0.5)).toEqual({ h: 180, s: 1, v: 1 });
    expect(spectrumAt(0, 1)).toEqual({ h: 0, s: 1, v: 0 });
  });
});

describe('SwatchesPanel', () => {
  it('sets the foreground on click and the background on Alt-click', () => {
    const store = setup('swatches');
    fireEvent.click(screen.getByRole('button', { name: 'Pure Red' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pure Blue' }), { altKey: true });
    expect(store.getState().foreground).toEqual({ r: 255, g: 0, b: 0 });
    expect(store.getState().background).toEqual({ r: 0, g: 0, b: 255 });
  });

  it('saves the foreground as a new swatch once', () => {
    const store = setup('swatches');
    act(() => store.getState().setColors({ foreground: { r: 1, g: 2, b: 3 } }));
    const button = screen.getByRole('button', { name: 'New swatch from the foreground colour' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(useSwatches.getState().swatches).toHaveLength(DEFAULT_SWATCHES.length + 1);
    expect(screen.getByRole('button', { name: '#010203' })).toBeTruthy();
  });
});
