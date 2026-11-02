import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument, docAttrs } from '../../shared/model/document';

import { WatermarkDialog } from './WatermarkDialog';

afterEach(cleanup);

const window = { id: 'test' } as WindowHandle;

function setup() {
  const store = createWriterStore(createDocument({ locale: 'en-US' }), [], null, 'Test');
  const onClose = vi.fn();
  render(
    <WindowContext.Provider value={window}>
      <WriterContext.Provider value={store}>
        <WatermarkDialog onClose={onClose} />
      </WriterContext.Provider>
    </WindowContext.Provider>,
  );
  const watermark = () => docAttrs(store.getState().editor.doc).watermark;
  return { onClose, watermark };
}

describe('WatermarkDialog', () => {
  it('marks the pages with text, laid across', () => {
    const { onClose, watermark } = setup();
    const text = screen.getByLabelText<HTMLInputElement>('Text:');
    expect(text.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Text watermark'));
    fireEvent.change(text, { target: { value: 'TOP SECRET' } });
    fireEvent.change(screen.getByLabelText('Size:'), { target: { value: '72' } });
    fireEvent.click(screen.getByLabelText('Horizontal'));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(watermark()).toEqual({
      kind: 'text',
      text: 'TOP SECRET',
      font: 'Calibri',
      size: 72,
      color: '#c0c0c0',
      diagonal: false,
      semitransparent: true,
    });
    fireEvent.click(screen.getByLabelText('No watermark'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(watermark()).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });

  it('leaves the pages alone when no picture is chosen', () => {
    const { watermark } = setup();
    fireEvent.click(screen.getByLabelText('Picture watermark'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(watermark()).toBeNull();
  });
});
