import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { VaultFile } from '../../shared/types';

import { QuickSwitcher } from './QuickSwitcher';

Element.prototype.scrollIntoView = vi.fn();
afterEach(cleanup);

const file = (rel: string): VaultFile => ({
  rel,
  name: rel,
  id: 1,
  size: 1,
  mtime: 0,
  isNote: true,
});

function setup(listing = false) {
  const onOpen = vi.fn();
  const onCreate = vi.fn(() => Promise.resolve());
  const onClose = vi.fn();
  render(
    <QuickSwitcher
      files={new Map(['Alpha.md', 'Beta.md'].map((rel) => [rel, file(rel)]))}
      facts={new Map()}
      recents={['Beta.md']}
      listing={listing}
      onOpen={onOpen}
      onCreate={onCreate}
      onClose={onClose}
    />,
  );
  return { onOpen, onCreate, onClose, input: screen.getByLabelText('Note name') };
}

describe('QuickSwitcher', () => {
  it('starts with recent notes in focus', () => {
    const { input } = setup();
    expect(document.activeElement).toBe(input);
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Beta');
  });

  it('opens the best match on Enter and in a new tab with Cmd held', () => {
    const { input, onOpen, onClose } = setup();
    fireEvent.change(input, { target: { value: 'alp' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onOpen).toHaveBeenLastCalledWith('Alpha.md', false);
    expect(onClose).toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter', metaKey: true });
    expect(onOpen).toHaveBeenLastCalledWith('Alpha.md', true);
  });

  it('moves with the arrow keys, going round at the ends', () => {
    const { input, onOpen } = setup();
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onOpen).toHaveBeenLastCalledWith('Alpha.md', false);
  });

  it('offers to create a note, and stays until that is done', async () => {
    const { input, onCreate, onClose } = setup();
    fireEvent.change(input, { target: { value: 'Gamma' } });
    fireEvent.click(screen.getByRole('option', { name: /Create “Gamma”/ }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith('Gamma'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('does not offer to create what may simply not be found yet', () => {
    const { input } = setup(true);
    fireEvent.change(input, { target: { value: 'Gamma zz' } });
    expect(screen.queryByRole('option')).toBeNull();
    expect(screen.getByText(/Still finding notes/)).toBeInTheDocument();
  });

  it('closes on Escape or a click outside', () => {
    const { input, onClose } = setup();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
