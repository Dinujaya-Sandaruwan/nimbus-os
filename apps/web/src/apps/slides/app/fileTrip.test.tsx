/** Opens, saves and reopens real .pptx bytes through the app, with only the disk faked. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';
import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { readPptx } from '../features/pptx/read';
import { writePptx } from '../features/pptx/write';
import { blankDeck, textOf } from '../shared/model/defaults';
import type { Deck } from '../shared/model/types';

const files = new Map<string, Uint8Array>();
const dialogs = vi.hoisted(() => ({ save: vi.fn<() => Promise<string | null>>() }));

vi.mock('@/system/fs', () => ({
  fs: {
    home: () => '/home/u',
    stat: (path: string) =>
      Promise.resolve(
        files.has(path) ? { size: files.get(path)?.length ?? 0, mode: 0o644, owner: 'u' } : null,
      ),
    read: (path: string) => {
      const data = files.get(path);
      return data ? Promise.resolve(data) : Promise.reject(new Error('missing'));
    },
    write: (path: string, data: Uint8Array) => {
      files.set(path, data);
      return Promise.resolve();
    },
  },
}));
vi.mock('@/system/fs/access', () => ({ canWrite: () => true }));
vi.mock('@/stores/file-dialogs', () => ({
  showOpenDialog: () => Promise.resolve(null),
  showSaveDialog: dialogs.save,
}));

const { default: SlidesApp } = await import('./SlidesApp');

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = () => undefined;
    unobserve = () => undefined;
    disconnect = () => undefined;
  },
);
Object.defineProperty(document, 'fonts', {
  value: {
    ready: Promise.resolve(),
    load: () => Promise.resolve([]),
    check: () => true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  },
});
Element.prototype.scrollIntoView = () => undefined;

afterEach(cleanup);
beforeEach(() => files.clear());

function deckSaying(words: string): Deck {
  const deck = blankDeck({ ...OFFICE_THEME });
  const title = deck.slides[0]?.elements[0];
  if (title?.kind !== 'shape') throw new Error('Expected a title.');
  title.text = textOf(words);
  return deck;
}

async function open(path: string) {
  const setTitle = vi.fn();
  const window = {
    id: 'w',
    focused: true,
    setTitle,
    setCloseGuard: () => () => undefined,
  } as unknown as WindowHandle;
  render(
    <WindowContext.Provider value={window}>
      <SlidesApp windowId="w" args={{ path }} />
    </WindowContext.Provider>,
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  return setTitle;
}

describe('a file through the app', () => {
  it('opens a presentation and saves it again intact', async () => {
    files.set('/home/u/Talk.pptx', writePptx(deckSaying('Hello from disk'), 'pptx'));
    const before = files.get('/home/u/Talk.pptx');
    const setTitle = await open('/home/u/Talk.pptx');
    expect(setTitle).toHaveBeenLastCalledWith('Talk.pptx');
    expect(screen.getAllByText('Hello from disk').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const after = files.get('/home/u/Talk.pptx');
    expect(after).not.toBe(before);
    if (!after) throw new Error('Expected the file.');
    const title = readPptx(after).deck.slides[0]?.elements[0];
    expect(title?.kind === 'shape' && title.text?.paras[0]?.runs[0]?.text).toBe('Hello from disk');
  });

  it('opens a template as a new deck that asks where to save', async () => {
    files.set('/home/u/Plan.potx', writePptx(deckSaying('From a template'), 'potx'));
    dialogs.save.mockResolvedValue('/home/u/Mine.pptx');
    const setTitle = await open('/home/u/Plan.potx');
    expect(setTitle.mock.lastCall?.[0]).not.toContain('.potx');
    expect(screen.getAllByText('From a template').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(dialogs.save).toHaveBeenCalled();
    expect(files.has('/home/u/Mine.pptx')).toBe(true);
  });

  it('suggests a PDF beside the deck, by name and folder', async () => {
    files.set('/home/u/Talk.pptx', writePptx(deckSaying('Hello from disk'), 'pptx'));
    dialogs.save.mockResolvedValue(null);
    await open('/home/u/Talk.pptx');
    fireEvent.click(screen.getByRole('button', { name: 'File' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Export' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Create PDF' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(dialogs.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ directory: '/home/u', defaultName: 'Talk.pdf' }),
    );
  });

  it('says so when a file isn’t a presentation', async () => {
    files.set('/home/u/Bad.pptx', new Uint8Array([1, 2, 3]));
    await open('/home/u/Bad.pptx');
    expect(screen.getByText(/couldn’t|can’t|isn’t/)).toBeInTheDocument();
  });
});
