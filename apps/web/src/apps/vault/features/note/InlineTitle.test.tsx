import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InlineTitle } from './InlineTitle';

function Harness({
  onRename,
  naming,
  onNamed,
}: {
  onRename: (name: string) => Promise<string | null>;
  naming?: boolean;
  onNamed?: () => string;
}) {
  const host = useRef<HTMLDivElement>(null);
  return (
    <div ref={host} data-testid="host">
      <InlineTitle
        rel="Dir/Idea.md"
        host={host}
        view="read"
        onRename={onRename}
        naming={naming}
        onNamed={onNamed}
      />
      <div data-note-scroller="" data-testid="scroller" />
    </div>
  );
}

const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note title' });

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {
        return undefined;
      }
      disconnect() {
        return undefined;
      }
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('InlineTitle', () => {
  it('shows the name without its extension', () => {
    render(<Harness onRename={vi.fn()} />);
    expect(field().value).toBe('Idea');
  });

  it('renames on Enter, and once only though leaving the field follows', async () => {
    const onRename = vi.fn(() => Promise.resolve<string | null>(null));
    render(<Harness onRename={onRename} />);
    field().focus();
    fireEvent.change(field(), { target: { value: 'Better  ' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    await waitFor(() => expect(onRename).toHaveBeenCalledTimes(1));
    expect(onRename).toHaveBeenCalledWith('Better');
  });

  it('renames when focus leaves', async () => {
    const onRename = vi.fn(() => Promise.resolve<string | null>(null));
    render(<Harness onRename={onRename} />);
    fireEvent.change(field(), { target: { value: 'Better' } });
    fireEvent.blur(field());
    await waitFor(() => expect(onRename).toHaveBeenCalledWith('Better'));
  });

  it('takes Escape to mean never mind', async () => {
    const onRename = vi.fn(() => Promise.resolve<string | null>(null));
    render(<Harness onRename={onRename} />);
    field().focus();
    fireEvent.change(field(), { target: { value: 'Better' } });
    fireEvent.keyDown(field(), { key: 'Escape' });
    await act(() => Promise.resolve());
    expect(onRename).not.toHaveBeenCalled();
    expect(field().value).toBe('Idea');
  });

  it('does nothing for an unchanged or empty name, which goes back to the real one', async () => {
    const onRename = vi.fn(() => Promise.resolve<string | null>(null));
    render(<Harness onRename={onRename} />);
    fireEvent.blur(field());
    fireEvent.change(field(), { target: { value: '   ' } });
    fireEvent.blur(field());
    await act(() => Promise.resolve());
    expect(onRename).not.toHaveBeenCalled();
    expect(field().value).toBe('Idea');
  });

  it('never takes a line break into the name', () => {
    render(<Harness onRename={vi.fn()} />);
    fireEvent.change(field(), { target: { value: 'One\nTwo' } });
    expect(field().value).toBe('One Two');
  });

  it('goes back to the old name when the rename fails', async () => {
    const onRename = vi.fn(() => Promise.reject(new Error('taken')));
    render(<Harness onRename={onRename} />);
    fireEvent.change(field(), { target: { value: 'Better' } });
    fireEvent.blur(field());
    await waitFor(() => expect(field().value).toBe('Idea'));
  });

  it('says why a name was refused, and leaves it in the field after Return', async () => {
    const onRename = vi.fn(() => Promise.resolve<string | null>('“Better” already exists here.'));
    render(<Harness onRename={onRename} />);
    field().focus();
    fireEvent.change(field(), { target: { value: 'Better' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists');
    expect(field().value).toBe('Better');
    expect(document.activeElement).toBe(field());
    fireEvent.change(field(), { target: { value: 'Bette' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('goes back to the old name when a refused name was clicked away from', async () => {
    const onRename = vi.fn(() => Promise.resolve<string | null>('“Better” already exists here.'));
    render(<Harness onRename={onRename} />);
    fireEvent.change(field(), { target: { value: 'Better' } });
    fireEvent.blur(field());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(field().value).toBe('Idea');
  });

  it('offers a new note’s name to be typed over, and says when it has', () => {
    const onNamed = vi.fn(() => '');
    render(<Harness onRename={vi.fn()} naming onNamed={onNamed} />);
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(0);
    expect(field().selectionEnd).toBe('Idea'.length);
    expect(onNamed).toHaveBeenCalled();
  });

  it('moves with the scroller, ignoring other things that scroll inside the note', () => {
    render(<Harness onRename={vi.fn()} />);
    const box = field().parentElement!.parentElement!;
    const scroller = screen.getByTestId('scroller');
    Object.defineProperty(scroller, 'scrollTop', { value: 30, configurable: true });
    fireEvent.scroll(scroller);
    expect(box.style.transform).toBe('translateY(-30px)');

    const table = document.createElement('div');
    screen.getByTestId('host').append(table);
    fireEvent.scroll(table);
    expect(box.style.transform).toBe('translateY(-30px)');
  });

  it('tells the views how much room to leave', () => {
    render(<Harness onRename={vi.fn()} />);
    expect(screen.getByTestId('host').style.getPropertyValue('--note-title-height')).toBe('0px');
  });
});
