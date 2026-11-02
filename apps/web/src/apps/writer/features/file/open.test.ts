import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PATHS_MIME } from '@/system/fs/dragData';

import { createWriterStore } from '../../shared/editor/store';
import { createDocument } from '../../shared/model/document';

import { dropDocuments } from './open';
import type { FileContext } from './save';

const launchApp = vi.hoisted(() => vi.fn());
vi.mock('@/system/launch', () => ({ launchApp }));

const dragging = (paths: string[]): DataTransfer =>
  ({
    types: [PATHS_MIME],
    files: [],
    getData: (type: string) => (type === PATHS_MIME ? JSON.stringify(paths) : ''),
  }) as unknown as DataTransfer;

/** A window with typing in it, so what's dropped opens in windows of their own. */
function typedIn(): FileContext {
  const store = createWriterStore(createDocument(), [], null, 'Document1');
  const { editor, apply } = store.getState();
  apply(editor.tr.insertText('x', 1));
  return {
    store,
    windowId: 'w',
    format: {
      read: () => createDocument(),
      write: () => new Uint8Array(),
      imports: { md: () => Promise.resolve(createDocument()) },
    },
  };
}

describe('dropping files on the window', () => {
  beforeEach(() => launchApp.mockClear());

  it('opens the documents among them', async () => {
    const taken = dropDocuments(typedIn(), dragging(['/a.docx', '/note.md', '/photo.png']));
    await vi.waitFor(() => expect(launchApp).toHaveBeenCalledTimes(2));
    expect(taken).toBe(true);
    expect(launchApp).toHaveBeenCalledWith('writer', { path: '/a.docx' });
    expect(launchApp).toHaveBeenCalledWith('writer', { path: '/note.md' });
  });

  it('leaves pictures for the page to take', () => {
    expect(dropDocuments(typedIn(), dragging(['/photo.png']))).toBe(false);
    expect(launchApp).not.toHaveBeenCalled();
  });
});
