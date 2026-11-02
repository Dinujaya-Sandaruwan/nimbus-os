import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createDocument } from '../../engine/document';
import { GRADIENT_PRESETS } from '../../engine/gradient';
import { createStudioStore, StudioContext } from '../../state/store';
import { defaultSettings } from '../../state/tools';
import { beginTransform } from '../../tools/transform';
import type { ToolApi } from '../../tools/types';
import { cropRatioValue, settingsKeyOf } from './option-keys';
import { OptionsBar } from './OptionsBar';

function setup() {
  const store = createStudioStore(createDocument(40, 30), null, 'Untitled');
  const api: ToolApi = { store, windowId: 'w', viewport: () => ({ width: 400, height: 300 }) };
  render(
    <StudioContext.Provider value={store}>
      <OptionsBar api={api} />
    </StudioContext.Provider>,
  );
  return { store, api };
}

function type(name: string, value: string) {
  const input = screen.getByRole('textbox', { name });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

beforeAll(() => {
  Element.prototype.setPointerCapture = vi.fn();
});

afterEach(cleanup);

describe('option keys', () => {
  it('maps tools to their settings', () => {
    expect(settingsKeyOf('lasso')).toBe('selection');
    expect(settingsKeyOf('burn')).toBe('tone');
    expect(settingsKeyOf('hand')).toBeNull();
  });

  it('finds the listed crop ratio', () => {
    expect(cropRatioValue(null)).toBe('');
    expect(cropRatioValue(16 / 9)).toBe('16:9');
    expect(cropRatioValue(1.234)).toBe('');
  });
});

describe('OptionsBar', () => {
  it('edits the brush size and opacity', () => {
    const { store } = setup();
    expect(screen.getByRole('toolbar', { name: 'Brush options' })).toBeTruthy();
    type('Size', '75');
    type('Opacity', '50');
    const { brush } = store.getState().settings;
    expect(brush.size).toBe(75);
    expect(brush.opacity).toBe(0.5);
  });

  it('clamps what is typed and steps with the arrow keys', () => {
    const { store } = setup();
    type('Size', '99999');
    expect(store.getState().settings.brush.size).toBe(2500);
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Size' }), { key: 'ArrowDown' });
    expect(store.getState().settings.brush.size).toBe(2499);
  });

  it('scrubs a value by dragging its label', () => {
    const { store } = setup();
    const label = screen.getByText('Size:');
    fireEvent.pointerDown(label, { button: 0, clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(label, { clientX: 120, pointerId: 1 });
    fireEvent.pointerUp(label, { pointerId: 1 });
    expect(store.getState().settings.brush.size).toBe(40);
  });

  it('hides hardness and flow for the pencil', () => {
    const { store } = setup();
    act(() => store.getState().setTool('pencil'));
    expect(screen.queryByRole('textbox', { name: 'Hardness' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Flow' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Opacity' })).toBeTruthy();
  });

  it('picks a selection mode', () => {
    const { store } = setup();
    act(() => store.getState().setTool('marquee-rect'));
    expect(screen.queryByLabelText('Anti-alias')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add to selection' }));
    expect(store.getState().settings.selection.mode).toBe('add');
    expect(
      screen.getByRole('button', { name: 'Add to selection' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('shares the selection mode with the magic wand', () => {
    const { store } = setup();
    act(() => store.getState().setTool('magic-wand'));
    fireEvent.click(screen.getByRole('button', { name: 'Subtract from selection' }));
    type('Tolerance', '10');
    fireEvent.click(screen.getByLabelText('Contiguous'));
    const { selection, wand } = store.getState().settings;
    expect(selection.mode).toBe('subtract');
    expect(wand).toMatchObject({ tolerance: 10, contiguous: false });
  });

  it('resets the tool options', () => {
    const { store } = setup();
    type('Size', '200');
    fireEvent.click(screen.getByRole('button', { name: 'Reset Brush options' }));
    expect(store.getState().settings.brush).toEqual(defaultSettings().brush);
  });

  it('has nothing to reset for the hand', () => {
    const { store } = setup();
    act(() => store.getState().setTool('hand'));
    const reset = screen.getByRole('button', { name: 'Reset Hand options' });
    expect((reset as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Fit Screen' })).toBeTruthy();
  });

  it('chooses a gradient and back', () => {
    const { store } = setup();
    act(() => store.getState().setTool('gradient'));
    const preset = GRADIENT_PRESETS[0];
    if (!preset) throw new Error('no presets');
    const picker = screen.getByRole('combobox', { name: 'Gradient' });
    fireEvent.change(picker, { target: { value: preset.name } });
    expect(store.getState().settings.gradient.stops).toEqual(preset.stops);
    fireEvent.change(picker, { target: { value: 'foreground' } });
    expect(store.getState().settings.gradient.stops).toBeNull();
  });

  it('offers commit and cancel while cropping', () => {
    const { store } = setup();
    act(() => store.getState().setTool('crop'));
    expect(screen.queryByRole('button', { name: 'Commit crop' })).toBeNull();
    act(() =>
      store
        .getState()
        .setInteraction({ kind: 'crop', rect: { x: 0, y: 0, width: 10, height: 10 } }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel crop' }));
    expect(store.getState().interaction).toBeNull();
    expect(store.getState().doc.width).toBe(40);
  });

  it('offers apply and cancel during Free Transform, whatever the tool', () => {
    const { store, api } = setup();
    expect(screen.queryByRole('button', { name: 'Apply transform' })).toBeNull();
    act(() => void beginTransform(api));
    expect(screen.getByRole('button', { name: 'Apply transform' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel transform' }));
    expect(store.getState().interaction).toBeNull();
    expect(screen.queryByRole('button', { name: 'Apply transform' })).toBeNull();
  });

  it('crops from the commit button', () => {
    const { store } = setup();
    act(() => store.getState().setTool('crop'));
    act(() =>
      store.getState().setInteraction({ kind: 'crop', rect: { x: 0, y: 0, width: 10, height: 8 } }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Commit crop' }));
    expect([store.getState().doc.width, store.getState().doc.height]).toEqual([10, 8]);
  });

  it('sets a crop ratio', () => {
    const { store } = setup();
    act(() => store.getState().setTool('crop'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Crop ratio' }), {
      target: { value: '1:1' },
    });
    expect(store.getState().settings.crop.ratio).toBe(1);
  });

  it('sets type options for new text', () => {
    const { store } = setup();
    act(() => store.getState().setTool('text'));
    fireEvent.click(screen.getByRole('button', { name: 'Italic' }));
    fireEvent.click(screen.getByRole('button', { name: 'Centre text' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Weight' }), {
      target: { value: '700' },
    });
    expect(store.getState().settings.text).toMatchObject({
      italic: true,
      align: 'center',
      weight: 700,
    });
  });

  it('shows the shape options that apply', () => {
    const { store } = setup();
    act(() => store.getState().setTool('shape'));
    expect(screen.getByRole('textbox', { name: 'Radius' })).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Shape' }), {
      target: { value: 'star' },
    });
    expect(screen.queryByRole('textbox', { name: 'Radius' })).toBeNull();
    type('Sides', '7');
    type('Indent', '30');
    expect(store.getState().settings.shape).toMatchObject({ type: 'star', sides: 7, inset: 0.3 });
  });
});
