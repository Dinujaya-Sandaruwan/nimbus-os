import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { styleIdAt } from '../../../shared/model/styleAt';
import { getStyle } from '../../../shared/model/styles';
import { rangeSelection } from '../../../shared/store/selection';
import {
  activeSheetOf,
  createSheetsStore,
  SheetsContext,
  useSheets,
  useSheetsStore,
} from '../../../shared/store/store';
import { formatKeyDown } from '../formatKeys';

import { FORMAT_CELLS, openFormatCells } from './formatCells';
import { FormatCellsDialog } from './FormatCellsDialog';

afterEach(cleanup);
// jsdom has no scrollIntoView, which the Font tab's lists call to keep their pick in view.
Element.prototype.scrollIntoView = () => undefined;
// Nor ResizeObserver, which the Pattern Style popover watches its anchor with.
globalThis.ResizeObserver = class {
  observe = () => undefined;
  unobserve = () => undefined;
  disconnect = () => undefined;
};

/** The app's dialog host, cut down to this one dialog. */
function Host() {
  const store = useSheetsStore();
  const name = useSheets((state) => state.dialog);
  const close = () => store.getState().set({ dialog: null, dialogTarget: null });
  return name === FORMAT_CELLS ? <FormatCellsDialog onClose={close} /> : null;
}

function setup() {
  const store = createSheetsStore();
  const sheet = () => activeSheetOf(store.getState());
  store.getState().transact('Typing', (tx) => tx.enter(sheet().id, 0, 0, '1234.5'));
  store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 1, right: 1 }));
  render(
    <SheetsContext.Provider value={store}>
      <Host />
    </SheetsContext.Provider>,
  );
  const style = (row: number, col: number) =>
    getStyle(store.getState().engine.workbook.styles, styleIdAt(sheet(), row, col));
  return { store, style };
}

// Text queries: role queries walk every swatch and font in the tabs, which is slow in jsdom.
const ok = () => fireEvent.click(screen.getByText('OK'));

describe('the Format Cells dialog', () => {
  it('opens with Ctrl+1 on the six tabs', async () => {
    const { store } = setup();
    formatKeyDown(store, {
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      code: 'Digit1',
    });
    const tabs = (await screen.findAllByRole('tab')).map((tab) => tab.textContent);
    expect(tabs).toEqual(['Number', 'Alignment', 'Font', 'Border', 'Fill', 'Protection']);
  });

  it('formats numbers from the Number tab, with a live sample', async () => {
    const { store, style } = setup();
    openFormatCells(store, 'number');
    fireEvent.click(await screen.findByRole('option', { name: 'Currency' }));
    expect(screen.getByTestId('number-sample').textContent).toBe('$1,234.50');
    fireEvent.click(screen.getByRole('option', { name: 'Percentage' }));
    expect(screen.getByTestId('number-sample').textContent).toBe('123450.00%');
    ok();
    expect(style(0, 0).numFmt).toBe('0.00%');
    expect(style(1, 1).numFmt).toBe('0.00%');
  });

  it('refuses a custom code it cannot read', async () => {
    const { store, style } = setup();
    openFormatCells(store, 'number');
    fireEvent.click(await screen.findByRole('option', { name: 'Custom' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Type' }), {
      target: { value: '0.0"' },
    });
    ok();
    expect(screen.getByText(/cannot use the number format/)).toBeTruthy();
    expect(style(0, 0).numFmt).toBe('General');
  });

  it('aligns, wraps and turns text from the Alignment tab', async () => {
    const { store, style } = setup();
    openFormatCells(store, 'alignment');
    fireEvent.change(await screen.findByLabelText('Horizontal:'), {
      target: { value: 'centerContinuous' },
    });
    fireEvent.click(screen.getByLabelText('Wrap text'));
    fireEvent.click(screen.getByRole('button', { name: 'Vertical text' }));
    ok();
    expect(style(0, 0)).toMatchObject({ hAlign: 'centerContinuous', wrap: true, rotation: 255 });
  });

  it('sets the font, effects and protection', async () => {
    const { store, style } = setup();
    openFormatCells(store, 'font');
    fireEvent.click(await screen.findByText('Bold Italic'));
    fireEvent.click(screen.getByLabelText('Superscript'));
    fireEvent.click(screen.getByText('Protection'));
    fireEvent.click(screen.getByLabelText('Locked'));
    ok();
    expect(style(1, 0)).toMatchObject({
      bold: true,
      italic: true,
      vertAlign: 'superscript',
      locked: false,
    });
  });

  it('draws an outline from the Border tab presets', async () => {
    const { store, style } = setup();
    openFormatCells(store, 'border');
    fireEvent.click(await screen.findByRole('radio', { name: 'thick' }));
    fireEvent.click(screen.getByRole('button', { name: 'Outline' }));
    ok();
    expect(style(0, 0).borderTop).toEqual({ style: 'thick', color: '#000000' });
    expect(style(1, 1).borderRight).toEqual({ style: 'thick', color: '#000000' });
    expect(style(0, 0).borderRight).toBeNull();
  });

  it('fills with a pattern from the Fill tab', async () => {
    const { store, style } = setup();
    openFormatCells(store, 'fill');
    fireEvent.click(await screen.findByLabelText('Pattern Style'));
    fireEvent.click(screen.getByTitle('25% Gray'));
    ok();
    expect(style(0, 0).fill).toMatchObject({ pattern: 'lightGray' });
  });

  it('reopens on the tab it was closed on', async () => {
    const { store } = setup();
    openFormatCells(store, 'fill');
    fireEvent.click(await screen.findByText('Cancel'));
    openFormatCells(store);
    expect((await screen.findByRole('tab', { selected: true })).textContent).toBe('Fill');
  });
});
