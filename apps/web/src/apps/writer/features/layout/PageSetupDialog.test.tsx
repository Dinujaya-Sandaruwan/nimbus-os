import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument, docAttrs } from '../../shared/model/document';

import { PageSetupDialog } from './PageSetupDialog';

afterEach(cleanup);

function setup(target: string | null = null) {
  const store = createWriterStore(createDocument({ locale: 'en-US' }), [], null, 'Test');
  store.getState().set({ dialogTarget: target });
  const onClose = vi.fn();
  render(
    <WriterContext.Provider value={store}>
      <PageSetupDialog onClose={onClose} />
    </WriterContext.Provider>,
  );
  const page = () => docAttrs(store.getState().editor.doc).page;
  return { onClose, page };
}

describe('PageSetupDialog', () => {
  it('sets mirrored margins and turns the page', () => {
    const { onClose, page } = setup();
    fireEvent.change(screen.getByLabelText('Top:'), { target: { value: '0.5' } });
    fireEvent.change(screen.getByLabelText('Multiple pages:'), { target: { value: 'mirror' } });
    fireEvent.change(screen.getByLabelText('Inside:'), { target: { value: '1.5' } });
    fireEvent.click(screen.getByLabelText('Landscape'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onClose).toHaveBeenCalled();
    expect(page()).toMatchObject({
      width: 792,
      height: 612,
      orientation: 'landscape',
      mirrorMargins: true,
      margins: { top: 108, bottom: 72, left: 72, right: 36 },
    });
  });

  it('opens on Paper for More Paper Sizes, taking a size typed in', () => {
    const { page } = setup('paper');
    fireEvent.change(screen.getByLabelText('Paper size:'), { target: { value: 'a4' } });
    fireEvent.change(screen.getByLabelText('Height:'), { target: { value: '5' } });
    expect(screen.getByLabelText<HTMLSelectElement>('Paper size:').value).toBe('custom');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(page()).toMatchObject({ width: 595.3, height: 360, orientation: 'landscape' });
  });

  it('stays open when the margins leave no room for text', () => {
    const { onClose, page } = setup();
    fireEvent.change(screen.getByLabelText('Left:'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Right:'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/no room/);
    expect(page().margins.left).toBe(72);
  });
});
