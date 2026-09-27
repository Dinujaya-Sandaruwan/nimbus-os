import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createDocument, type PixelLayer } from '../../engine/document';
import { rectMask } from '../../engine/mask';
import type { StudioDialog } from '../../state/dialogs';
import { createStudioStore, StudioContext } from '../../state/store';
import type { ToolApi } from '../../tools/types';
import { DialogHost } from './DialogHost';

function setup() {
  const store = createStudioStore(createDocument(4, 4), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  render(
    <StudioContext.Provider value={store}>
      <DialogHost api={api} />
    </StudioContext.Provider>,
  );
  return store;
}

const open = (store: ReturnType<typeof setup>, dialog: StudioDialog) =>
  act(() => store.getState().set({ dialog }));

const firstRed = (store: ReturnType<typeof setup>) =>
  (store.getState().doc.layers[0] as PixelLayer).pixels.data[0];

afterEach(cleanup);

describe('DialogHost', () => {
  it('applies an adjustment on OK and closes', () => {
    const store = setup();
    open(store, { kind: 'adjustment', adjustment: 'invert' });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(firstRed(store)).toBe(0);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Invert');
    expect(store.getState().dialog).toBeNull();
  });

  it('leaves the layer alone on Cancel', () => {
    const store = setup();
    const before = store.getState().history.entries.length;
    open(store, { kind: 'adjustment', adjustment: 'invert' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(firstRed(store)).toBe(255);
    expect(store.getState().history.entries).toHaveLength(before);
    expect(store.getState().preview.doc).toBeNull();
  });

  it('remembers a filter’s settings for Last Filter', () => {
    const store = setup();
    open(store, { kind: 'filter', id: 'gaussian-blur' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter' });
    expect(store.getState().lastFilter?.id).toBe('gaussian-blur');
    expect(store.getState().dialog).toBeNull();
  });

  it('resizes the image keeping proportions', () => {
    const store = setup();
    open(store, { kind: 'image-size' });
    const width = screen.getByRole('textbox', { name: 'Width' });
    fireEvent.change(width, { target: { value: '8' } });
    fireEvent.blur(width);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    const { doc } = store.getState();
    expect([doc.width, doc.height]).toEqual([8, 8]);
  });

  it('grows the canvas from the chosen anchor', () => {
    const store = setup();
    open(store, { kind: 'canvas-size' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Relative' }));
    const width = screen.getByRole('textbox', { name: 'Width' });
    fireEvent.change(width, { target: { value: '2' } });
    fireEvent.blur(width);
    fireEvent.click(screen.getByRole('radio', { name: 'left' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Canvas extension color' }), {
      target: { value: 'black' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    const { doc } = store.getState();
    expect([doc.width, doc.height]).toEqual([6, 4]);
    const { pixels } = doc.layers[0] as PixelLayer;
    // The old canvas stays on the left; the new columns are black.
    expect([pixels.data[3 * 4], pixels.data[4 * 4], pixels.data[5 * 4]]).toEqual([255, 0, 0]);
  });

  it('strokes the selection with the foreground colour', () => {
    const store = setup();
    const { doc } = store.getState();
    act(() => {
      store
        .getState()
        .commit('Select', {
          ...doc,
          selection: rectMask(4, 4, { x: 1, y: 1, width: 2, height: 2 }),
        });
      store.getState().setColors({ foreground: { r: 0, g: 0, b: 0 } });
    });
    open(store, { kind: 'stroke' });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(store.getState().history.entries.at(-1)?.label).toBe('Stroke');
    const { pixels } = store.getState().doc.layers[0] as PixelLayer;
    expect(pixels.data[(1 * 4 + 1) * 4]).toBeLessThan(128);
  });

  it('expands the selection by the typed amount', () => {
    const store = setup();
    const { doc } = store.getState();
    act(() => {
      store
        .getState()
        .commit('Select', {
          ...doc,
          selection: rectMask(4, 4, { x: 1, y: 1, width: 2, height: 2 }),
        });
    });
    open(store, { kind: 'modify-selection', op: 'expand' });
    const amount = screen.getByRole('textbox', { name: 'Expand By' });
    fireEvent.change(amount, { target: { value: '1' } });
    fireEvent.blur(amount);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(store.getState().doc.selection?.data[0]).toBeGreaterThan(128);
  });

  it('sets the colour typed as hex', () => {
    const store = setup();
    open(store, { kind: 'color', target: 'background' });
    const hex = screen.getByRole('textbox', { name: 'Hex' });
    fireEvent.change(hex, { target: { value: '3366cc' } });
    fireEvent.blur(hex);
    expect(screen.getByRole('textbox', { name: 'R' })).toHaveProperty('value', '51');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(store.getState().background).toEqual({ r: 51, g: 102, b: 204 });
  });

  it('turns on a drop shadow as a layer style', () => {
    const store = setup();
    const [layer] = store.getState().doc.layers;
    open(store, { kind: 'layer-style', layerId: layer!.id });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Drop Shadow' }));
    const distance = screen.getByRole('textbox', { name: 'Distance' });
    fireEvent.change(distance, { target: { value: '12' } });
    fireEvent.blur(distance);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    const shadow = store.getState().doc.layers[0]?.effects.dropShadow;
    expect(shadow?.enabled).toBe(true);
    expect(shadow?.distance).toBe(12);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Layer Style');
  });

  it('creates a document of the typed size', () => {
    const store = setup();
    open(store, { kind: 'new-document' });
    const width = screen.getByRole('textbox', { name: 'Width' });
    fireEvent.change(width, { target: { value: '640' } });
    fireEvent.blur(width);
    fireEvent.change(screen.getByRole('combobox', { name: 'Background Contents' }), {
      target: { value: 'transparent' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    const { doc } = store.getState();
    expect([doc.width, doc.height]).toEqual([640, 800]);
    expect(doc.layers[0]?.name).toBe('Layer 1');
    expect(store.getState().dialog).toBeNull();
  });

  it('offers export settings for the chosen format', () => {
    const store = setup();
    open(store, { kind: 'export' });
    expect(screen.queryByRole('textbox', { name: 'Quality' })).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Format' }), {
      target: { value: 'jpg' },
    });
    expect(screen.getByRole('textbox', { name: 'Quality' })).toBeTruthy();
    expect(screen.getByText(/4 × 4 px/)).toBeTruthy();
  });
});
