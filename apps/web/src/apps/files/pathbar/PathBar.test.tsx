import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FileEntry } from '@/system/fs';

const list = vi.fn<(path: string) => Promise<FileEntry[]>>();
const stat = vi.fn<(path: string) => Promise<FileEntry | null>>();
vi.mock('@/system/fs', () => ({ fs: { list, stat } }));
vi.mock('@/system/fs/listing-cache', () => ({ listingCache: { get: () => null } }));
vi.mock('@/system/fs/trash', () => ({
  trashFilesDir: () => '/home/ana/.local/share/Trash/files',
}));

const LOCKED = '/home/ana/Documents/Secret';
vi.mock('@/system/locks', () => ({
  useLocks: (pick: (state: { unlocked: Set<string> }) => unknown) => pick({ unlocked: new Set() }),
  isShut: (path: string) => path === LOCKED || path.startsWith(`${LOCKED}/`),
  lockedRootOf: (path: string) =>
    path === LOCKED || path.startsWith(`${LOCKED}/`) ? LOCKED : null,
}));

const openMenu = vi.fn();
vi.mock('@/shell/menu/context-menu', () => ({
  useContextMenu: { getState: () => ({ open: openMenu }) },
}));

const { PathBar } = await import('./PathBar');

const folder = (path: string): FileEntry =>
  ({ name: path.slice(path.lastIndexOf('/') + 1), path, type: 'directory' }) as FileEntry;
const file = (path: string): FileEntry =>
  ({ name: path.slice(path.lastIndexOf('/') + 1), path, type: 'file' }) as FileEntry;

const settle = (ms = 100) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

function setup(editing: boolean, path = '/home/ana/Documents/Notes') {
  const handlers = {
    onEditingChange: vi.fn(),
    onNavigate: vi.fn(),
    onReveal: vi.fn(),
    onDrop: vi.fn(),
  };
  render(
    <PathBar path={path} home="/home/ana" editing={editing} canDrop={() => true} {...handlers} />,
  );
  return handlers;
}

function type(text: string) {
  fireEvent.change(screen.getByLabelText('Go to folder'), { target: { value: text } });
}

describe('the address bar', () => {
  beforeEach(() => {
    list.mockReset().mockResolvedValue([]);
    stat.mockReset();
    openMenu.mockReset();
  });
  afterEach(cleanup);

  it('goes to a folder on the way here when it is clicked', () => {
    const { onNavigate, onEditingChange } = setup(false);
    fireEvent.click(screen.getByRole('button', { name: 'Documents' }));
    expect(onNavigate).toHaveBeenCalledWith('/home/ana/Documents');
    expect(onEditingChange).not.toHaveBeenCalled();
  });

  it('starts typing when the current folder is clicked', () => {
    const { onNavigate, onEditingChange } = setup(false);
    fireEvent.click(screen.getByRole('button', { name: 'Notes' }));
    expect(onEditingChange).toHaveBeenCalledWith(true);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('starts typing when the empty part of the bar is clicked', () => {
    const { onEditingChange } = setup(false);
    fireEvent.click(screen.getByRole('navigation', { name: 'Folder path' }));
    expect(onEditingChange).toHaveBeenCalledWith(true);
  });

  it('accepts files dropped on a folder on the way here', () => {
    const { onDrop } = setup(false);
    fireEvent.drop(screen.getByRole('button', { name: 'Documents' }));
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop.mock.calls[0]?.[1]).toBe('/home/ana/Documents');
  });

  it('lists the folders inside from a chevron, leaving files and hidden folders out', async () => {
    list.mockResolvedValue([
      folder('/home/ana/Documents/Notes'),
      file('/home/ana/Documents/a.txt'),
      folder('/home/ana/Documents/.hidden'),
    ]);
    const { onNavigate } = setup(false);
    fireEvent.click(screen.getByRole('button', { name: 'Folders in Documents' }));
    await settle();
    const entries = openMenu.mock.calls[0]?.[1] as { label: string; onSelect: () => void }[];
    expect(entries.map((entry) => entry.label)).toEqual(['Notes']);
    entries[0]?.onSelect();
    expect(onNavigate).toHaveBeenCalledWith('/home/ana/Documents/Notes');
  });

  it('shows a spinner on the chevron while listing, and lists once however often it is clicked', async () => {
    let answer: (entries: FileEntry[]) => void = () => undefined;
    list.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    setup(false);
    const chevron = screen.getByRole('button', { name: 'Folders in Documents' });
    fireEvent.click(chevron);
    fireEvent.click(chevron);
    expect(chevron.getAttribute('aria-busy')).toBe('true');
    expect(list).toHaveBeenCalledTimes(1);
    await act(async () => {
      answer([]);
      await Promise.resolve();
    });
    expect(chevron.getAttribute('aria-busy')).toBeNull();
    expect(openMenu.mock.calls[0]?.[1]).toEqual([{ label: 'No folders inside', disabled: true }]);
  });

  it("won't list a shut folder from its chevron", () => {
    setup(false, LOCKED);
    const chevron = screen.getByRole<HTMLButtonElement>('button', { name: 'Folders in Secret' });
    expect(chevron.disabled).toBe(true);
  });

  it('starts with the path written out and selected', () => {
    setup(true);
    const input = screen.getByLabelText<HTMLInputElement>('Go to folder');
    expect(input.value).toBe('~/Documents/Notes/');
    expect(document.activeElement).toBe(input);
    expect(input.selectionEnd! - input.selectionStart!).toBe(input.value.length);
  });

  it('goes to a typed folder on Enter', async () => {
    stat.mockResolvedValue(folder('/home/ana/Books'));
    const { onNavigate, onEditingChange } = setup(true);
    type('~/Books');
    fireEvent.keyDown(screen.getByLabelText('Go to folder'), { key: 'Enter' });
    await settle();
    expect(onNavigate).toHaveBeenCalledWith('/home/ana/Books');
    expect(onEditingChange).toHaveBeenCalledWith(false);
  });

  it('shows a typed file in its folder', async () => {
    stat.mockResolvedValue(file('/home/ana/a.txt'));
    const { onNavigate, onReveal } = setup(true);
    type('~/a.txt');
    fireEvent.keyDown(screen.getByLabelText('Go to folder'), { key: 'Enter' });
    await settle();
    expect(onReveal).toHaveBeenCalledWith('/home/ana/a.txt');
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('says when a typed path is not there, and keeps the typing', async () => {
    stat.mockResolvedValue(null);
    const { onNavigate, onEditingChange } = setup(true);
    type('~/Nope');
    fireEvent.keyDown(screen.getByLabelText('Go to folder'), { key: 'Enter' });
    await settle();
    expect(screen.getByRole('alert').textContent).toContain('Nope');
    expect(onNavigate).not.toHaveBeenCalled();
    expect(onEditingChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLInputElement>('Go to folder').value).toBe('~/Nope');
  });

  it('stops at the password for anything typed inside a shut folder, without looking inside', async () => {
    const { onNavigate } = setup(true);
    type(`${LOCKED}/private/plan.pdf`);
    fireEvent.keyDown(screen.getByLabelText('Go to folder'), { key: 'Enter' });
    await settle();
    expect(onNavigate).toHaveBeenCalledWith(LOCKED);
    expect(stat).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalledWith(`${LOCKED}/private`);
  });

  it('asks only once when Enter is pressed again while it is going', async () => {
    stat.mockReturnValue(new Promise(() => undefined));
    setup(true);
    type('~/Books');
    const input = screen.getByLabelText('Go to folder');
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter' });
    await settle(200);
    expect(stat).toHaveBeenCalledTimes(1);
    expect(input.getAttribute('aria-busy')).toBe('true');
  });

  it("doesn't go there after being cancelled while it was looking", async () => {
    let answer: (entry: FileEntry) => void = () => undefined;
    stat.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { onNavigate } = setup(true);
    type('~/Books');
    fireEvent.keyDown(screen.getByLabelText('Go to folder'), { key: 'Enter' });
    cleanup();
    await act(async () => {
      answer(folder('/home/ana/Books'));
      await Promise.resolve();
    });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('suggests folders, completes with Tab and chooses with the arrows', async () => {
    list.mockResolvedValue([folder('/home/ana/Books'), folder('/home/ana/Bin')]);
    stat.mockResolvedValue(folder('/home/ana/Books'));
    const { onNavigate } = setup(true);
    type('~/B');
    await settle();
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Bin', 'Books']);
    const input = screen.getByLabelText<HTMLInputElement>('Go to folder');
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(input.value).toBe('~/Bin/');
    type('~/B');
    await settle();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    await settle();
    expect(onNavigate).toHaveBeenCalledWith('/home/ana/Books');
  });

  it('suggests nothing inside a shut folder', async () => {
    setup(true);
    type(`${LOCKED}/`);
    await settle();
    expect(list).not.toHaveBeenCalledWith(LOCKED);
    expect(screen.queryByRole('option')).toBeNull();
  });

  it('cancels on Escape and when focus leaves, without leaking keys to Files', () => {
    const outer = vi.fn();
    const { onEditingChange, onNavigate } = setup(true);
    document.body.addEventListener('keydown', outer);
    const input = screen.getByLabelText('Go to folder');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onEditingChange).toHaveBeenCalledWith(false);
    fireEvent.blur(input);
    expect(onEditingChange).toHaveBeenCalledTimes(2);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(outer).not.toHaveBeenCalled();
    document.body.removeEventListener('keydown', outer);
  });
});
