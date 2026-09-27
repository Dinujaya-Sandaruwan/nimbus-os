import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { addMask, newAdjustmentLayer } from '../../commands/layer';
import { activeLayer, createStudioStore, StudioContext } from '../../state/store';
import { createDocument } from '../../engine/document';
import type { ToolApi } from '../../tools/types';
import { invertMask, placeLayer, setAdjustment } from './properties-actions';
import { PropertiesPanel } from './PropertiesPanel';

function setup(render_ = true) {
  const store = createStudioStore(createDocument(4, 4), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 100, height: 100 }) };
  if (render_) {
    render(
      <StudioContext.Provider value={store}>
        <PropertiesPanel api={api} />
      </StudioContext.Provider>,
    );
  }
  return { store, api };
}

function type(name: string, value: string) {
  const input = screen.getByRole('textbox', { name });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

afterEach(cleanup);

describe('properties actions', () => {
  it('merges repeated adjustment edits into one step', () => {
    const { store, api } = setup(false);
    newAdjustmentLayer(api, 'brightness-contrast');
    const id = store.getState().doc.activeId ?? '';
    const steps = store.getState().history.entries.length;
    const base = { kind: 'brightness-contrast', brightness: 10, contrast: 0 } as const;
    setAdjustment(api, id, { ...base, brightness: 10 });
    setAdjustment(api, id, { ...base, brightness: 20 });
    expect(store.getState().history.entries).toHaveLength(steps + 1);
  });

  it('moves a linked mask with its layer', () => {
    const { store, api } = setup(false);
    addMask(api, 'reveal-all');
    const id = store.getState().doc.activeId ?? '';
    placeLayer(api, id, 3, -2);
    const layer = activeLayer(store.getState());
    expect(layer && 'x' in layer ? [layer.x, layer.y] : null).toEqual([3, -2]);
    expect([layer?.mask?.x, layer?.mask?.y]).toEqual([3, -2]);
  });

  it('inverts a mask, beyond its edges too', () => {
    const { store, api } = setup(false);
    addMask(api, 'reveal-all');
    invertMask(api, store.getState().doc.activeId ?? '');
    const mask = activeLayer(store.getState())?.mask;
    expect(mask?.outside).toBe(0);
    expect(mask?.mask.data.every((v) => v === 0)).toBe(true);
  });
});

describe('PropertiesPanel', () => {
  it('shows the document when no layer is active', () => {
    const { store } = setup();
    act(() => store.getState().update({ ...store.getState().doc, activeId: null }));
    expect(screen.getByRole('heading', { name: 'Document' })).toBeTruthy();
    expect(screen.getAllByText('4 px', { selector: 'dd' })).toHaveLength(2);
  });

  it('edits an adjustment layer in place', () => {
    const { store, api } = setup();
    act(() => newAdjustmentLayer(api, 'brightness-contrast'));
    expect(screen.getByRole('heading', { name: 'Brightness/Contrast' })).toBeTruthy();
    type('Brightness', '40');
    const layer = activeLayer(store.getState());
    expect(layer?.kind === 'adjustment' && layer.adjustment).toMatchObject({ brightness: 40 });
  });

  it('sets mask density while the mask is being edited', () => {
    const { store, api } = setup();
    act(() => {
      addMask(api, 'reveal-all');
      store.getState().setEditMask(true);
    });
    type('Density', '25');
    expect(activeLayer(store.getState())?.mask?.density).toBeCloseTo(0.25);
  });
});
