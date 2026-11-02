import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createWriterStore } from '../../shared/editor/store';
import { createDocument } from '../../shared/model/document';

import { autoSaveNow, useAutoSavePrefs } from './autoSave';
import type { FileContext } from './save';

const write = vi.fn(() => Promise.resolve());

vi.mock('@/system/fs', () => ({
  fs: {
    stat: () => Promise.resolve(null),
    write: (...args: unknown[]) => (write as (...a: unknown[]) => Promise<void>)(...args),
  },
}));

vi.mock('@/stores/dialogs', () => ({ showDialog: () => Promise.resolve(null) }));

const contextFor = (path: string | null): FileContext => ({
  store: createWriterStore(createDocument(), [], path, 'a.docx'),
  windowId: 'w',
  format: { read: () => createDocument(), write: () => new Uint8Array([1]), imports: {} },
});

const edit = ({ store }: FileContext) => {
  const { editor, apply } = store.getState();
  apply(editor.tr.insertText('x', 1));
};

describe('AutoSave', () => {
  beforeEach(() => {
    write.mockClear();
    useAutoSavePrefs.getState().set(true);
  });
  afterEach(() => {
    write.mockReset();
    write.mockImplementation(() => Promise.resolve());
  });

  it('writes an edited document to its file and marks it saved', async () => {
    const ctx = contextFor('/a.docx');
    edit(ctx);
    await autoSaveNow(ctx);
    expect(write).toHaveBeenCalledTimes(1);
    const { editor, saved } = ctx.store.getState();
    expect(editor.doc).toBe(saved);
  });

  it('leaves alone a document with nothing new, no file, or another kind of file', async () => {
    await autoSaveNow(contextFor('/a.docx'));
    const unsaved = contextFor(null);
    edit(unsaved);
    await autoSaveNow(unsaved);
    const converted = contextFor('/a.pdf');
    edit(converted);
    await autoSaveNow(converted);
    expect(write).not.toHaveBeenCalled();
  });

  it('turns itself off when a write fails, rather than complain at every pause', async () => {
    write.mockImplementation(() => Promise.reject(new Error('full')));
    const ctx = contextFor('/a.docx');
    edit(ctx);
    await autoSaveNow(ctx);
    expect(useAutoSavePrefs.getState().on).toBe(false);
  });
});
