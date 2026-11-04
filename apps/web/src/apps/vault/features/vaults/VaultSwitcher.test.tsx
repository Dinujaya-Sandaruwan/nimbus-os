import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IoEntry } from '../../shared/types';

import { loadRecentVaults, rememberVault } from './recents';
import { VaultSwitcher } from './VaultSwitcher';

Element.prototype.scrollIntoView = vi.fn();

const HOME = '/home/ann';

/** Lets the switcher finish looking at the disk. */
const settle = () => act(() => Promise.resolve());

/** A made-up disk: every folder listed here exists, and holds what's listed. */
function diskOf(tree: Record<string, string[]>) {
  const entry = (path: string): IoEntry => {
    const name = path.slice(path.lastIndexOf('/') + 1);
    return {
      id: 1,
      name,
      path,
      type: path in tree || name.startsWith('.') ? 'directory' : 'file',
      size: 0,
      mtime: 0,
    };
  };
  const everything = new Set(
    Object.entries(tree).flatMap(([dir, names]) => [dir, ...names.map((n) => `${dir}/${n}`)]),
  );
  return {
    list: vi.fn((path: string) => {
      const names = tree[path];
      if (!names) return Promise.reject(new Error('not there'));
      return Promise.resolve(names.map((name) => entry(`${path}/${name}`)));
    }),
    stat: vi.fn((path: string) => Promise.resolve(everything.has(path) ? entry(path) : null)),
  };
}

const DISK = {
  [HOME]: ['Documents'],
  [`${HOME}/Documents`]: ['My Notes', 'Plans', 'Empty'],
  [`${HOME}/Documents/My Notes`]: ['.obsidian', 'Sub'],
  [`${HOME}/Documents/My Notes/Sub`]: [],
  [`${HOME}/Documents/Plans`]: ['.obsidian'],
  [`${HOME}/Documents/Empty`]: [],
};
const ROOT = `${HOME}/Documents/My Notes`;

function show(onOpen = vi.fn(() => Promise.resolve()), onClose = vi.fn()) {
  const io = diskOf(DISK);
  render(<VaultSwitcher root={ROOT} home={HOME} io={io} onOpen={onOpen} onClose={onClose} />);
  return { onOpen, onClose, io };
}

describe('VaultSwitcher', () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it('lists recent vaults without the one already open, then Choose Folder', async () => {
    rememberVault(`${HOME}/Documents/Plans`);
    rememberVault(ROOT);
    show();
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([
      expect.stringContaining('Plans'),
      'Choose Folder…',
    ]);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    await settle();
  });

  it('says what happens to this window', async () => {
    show();
    expect(screen.getByText(/Opens here in place of “My Notes”/)).toBeInTheDocument();
    await settle();
  });

  it('opens a recent vault with Return, showing that it is busy until that is done', async () => {
    rememberVault(`${HOME}/Documents/Plans`);
    let finish: () => void = () => undefined;
    const onOpen = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { onClose } = show(onOpen);
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Vault name' }), { key: 'Enter' });
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith(`${HOME}/Documents/Plans`));
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-busy', 'true');
    // A second Return doesn't start it twice.
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Vault name' }), { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await act(() => {
      finish();
      return Promise.resolve();
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('marks a recent vault that has gone, and can forget it', async () => {
    rememberVault('/gone/Old Notes');
    show();
    expect(await screen.findByText('Not found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Old Notes from this list' }));
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(loadRecentVaults()).toEqual([]);
  });

  it('filters by typing, and always keeps Choose Folder', async () => {
    rememberVault(`${HOME}/Documents/Plans`);
    show();
    fireEvent.change(screen.getByRole('textbox', { name: 'Vault name' }), {
      target: { value: 'zzz' },
    });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Choose Folder…']);
    await settle();
  });

  it('leaves a resting mouse out of it, only a moving one picks a row', async () => {
    rememberVault(`${HOME}/Documents/Plans`);
    show();
    const options = screen.getAllByRole('option');
    fireEvent.mouseEnter(options[1] as Element);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    fireEvent.mouseMove(options[1] as Element);
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    await settle();
  });

  describe('choosing a folder', () => {
    const browse = async () => {
      const shown = show();
      fireEvent.click(screen.getByRole('option', { name: 'Choose Folder…' }));
      await screen.findByRole('option', { name: /^Plans/ });
      return shown;
    };
    const openButton = () => screen.getByRole('button', { name: /^Open “/ });

    it('starts beside the vault that is open, and walks into folders', async () => {
      await browse();
      expect(screen.getByRole('dialog', { name: /Choose a folder/ })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('option', { name: /^Plans/ }));
      expect(await screen.findByRole('button', { name: 'Open “Plans”' })).toBeEnabled();
    });

    it('marks the folders that are vaults already, and the one open here', async () => {
      await browse();
      expect(await screen.findByRole('option', { name: /^Plans\s*Vault$/ })).toBeInTheDocument();
      expect(
        await screen.findByRole('option', { name: /^My Notes\s*Open here$/ }),
      ).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Empty' })).toBeInTheDocument();
    });

    it('offers nothing to open until a folder is chosen', async () => {
      const { onOpen } = await browse();
      expect(screen.getByRole('button', { name: 'Choose a folder' })).toBeDisabled();
      expect(screen.getByRole('status')).toHaveTextContent('Go into the folder to open');
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Enter' });
      await settle();
      expect(onOpen).not.toHaveBeenCalled();
    });

    it('opens a folder with no notes and no folders in it', async () => {
      const { onOpen, onClose } = await browse();
      fireEvent.click(screen.getByRole('option', { name: 'Empty' }));
      expect(await screen.findByText(/No folders inside/)).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Nothing is added to this folder');
      fireEvent.click(openButton());
      await waitFor(() => expect(onOpen).toHaveBeenCalledWith(`${HOME}/Documents/Empty`));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });

    it('says when a folder is inside a vault, and opens that vault', async () => {
      await browse();
      fireEvent.click(screen.getByRole('option', { name: /^My Notes/ }));
      expect(await screen.findByText('This vault is already open here.')).toBeInTheDocument();
      expect(openButton()).toBeDisabled();
      fireEvent.click(await screen.findByRole('option', { name: 'Sub' }));
      expect(await screen.findByText(/part of “My Notes”.*opens whole/)).toBeInTheDocument();
      expect(openButton()).toBeDisabled();
      expect(screen.getByText('No folders inside.')).toBeInTheDocument();
    });

    it('goes up by button, by breadcrumb and by keyboard', async () => {
      await browse();
      fireEvent.click(screen.getByRole('button', { name: 'Up a folder' }));
      expect(await screen.findByRole('option', { name: 'Documents' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('option', { name: 'Documents' }));
      await screen.findByRole('option', { name: /^Plans/ });
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await screen.findByRole('option', { name: 'Documents' });
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'ArrowDown' });
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Enter' });
      await screen.findByRole('option', { name: /^Plans/ });
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Backspace' });
      await screen.findByRole('option', { name: 'Documents' });
    });

    it('takes Return with nothing picked as the Open button', async () => {
      const { onOpen } = await browse();
      fireEvent.click(screen.getByRole('option', { name: /^Plans/ }));
      await screen.findByRole('button', { name: 'Open “Plans”' });
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Enter' });
      await waitFor(() => expect(onOpen).toHaveBeenCalledWith(`${HOME}/Documents/Plans`));
    });

    it('says when a folder cannot be read, and can still go up', async () => {
      localStorage.clear();
      const io = diskOf({ [HOME]: [] });
      render(
        <VaultSwitcher
          root="/nowhere/here"
          home={HOME}
          io={io}
          onOpen={vi.fn(() => Promise.resolve())}
          onClose={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByRole('option', { name: 'Choose Folder…' }));
      expect(await screen.findByText('This folder couldn’t be read.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Up a folder' })).toBeEnabled();
    });

    it('closes altogether on Escape, and goes back to the list with the button', async () => {
      const { onClose } = await browse();
      fireEvent.click(screen.getByRole('button', { name: 'Recent vaults' }));
      await waitFor(() =>
        expect(screen.getByRole('textbox', { name: 'Vault name' })).toBeInTheDocument(),
      );
      fireEvent.click(screen.getByRole('option', { name: 'Choose Folder…' }));
      await screen.findByRole('option', { name: /^Plans/ });
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
      expect(onClose).toHaveBeenCalled();
    });
  });
});
