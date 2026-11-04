import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Palette } from './Palette';

afterEach(cleanup);

function TestPalette({ onClose = () => undefined }: { onClose?: () => void }) {
  return (
    <Palette
      label="Pick"
      placeholder="Type"
      inputLabel="Query"
      listLabel="Rows"
      query=""
      onQueryChange={() => undefined}
      count={0}
      current={0}
      onPick={() => undefined}
      onChoose={() => undefined}
      onClose={onClose}
      hint="Hint"
    >
      <li>Row</li>
    </Palette>
  );
}

/** A window with a note in it, whose palette opens and closes from outside. */
function Shell({ startOpen = false }: { startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [note, setNote] = useState(true);
  return (
    <StrictMode>
      <div data-vault-shell>
        {note && <textarea aria-label="Note" data-pane-focus />}
        <textarea aria-label="Second note" data-pane-focus={note ? undefined : ''} />
        <button onClick={() => setOpen(true)}>Open</button>
        <button onClick={() => setOpen(false)}>Close</button>
        <button onClick={() => setNote(false)}>Drop note</button>
        {open && <TestPalette onClose={() => setOpen(false)} />}
      </div>
      <input aria-label="Another window" />
    </StrictMode>
  );
}

const nextFrame = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open' }));
const query = () => screen.getByRole('textbox', { name: 'Query' });
const note = () => screen.getByRole('textbox', { name: 'Note' });

describe('a palette and the keyboard', () => {
  it('takes focus from the note, under StrictMode’s rehearsed unmount too', async () => {
    render(<Shell />);
    note().focus();
    open();
    expect(document.activeElement).toBe(query());
    await nextFrame();
    expect(document.activeElement).toBe(query());
  });

  it('gives it back to the note on close', () => {
    render(<Shell />);
    note().focus();
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.activeElement).toBe(note());
  });

  it('pulls focus back when the note behind focuses itself', () => {
    render(<Shell startOpen />);
    expect(document.activeElement).toBe(query());
    act(() => note().focus());
    expect(document.activeElement).toBe(query());
  });

  it('gives the box a key pressed with focus lost to the page, so Escape still closes it', () => {
    let closed = 0;
    render(<TestPalette onClose={() => (closed += 1)} />);
    act(() => (document.activeElement as HTMLElement).blur());
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(closed).toBe(1);
  });

  it('catches a key pressed with focus lost to the page', () => {
    render(<Shell startOpen />);
    query().blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(window, { key: 'a' });
    expect(document.activeElement).toBe(query());
  });

  it('leaves another window’s field alone', () => {
    render(<Shell startOpen />);
    const other = screen.getByRole('textbox', { name: 'Another window' });
    act(() => other.focus());
    fireEvent.keyDown(other, { key: 'a' });
    expect(document.activeElement).toBe(other);
  });

  it('opened from a menu, gets focus when the menu closes, and gives it to the note', async () => {
    const { rerender } = render(<Shell />);
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    menu.tabIndex = -1;
    document.body.append(menu);
    menu.focus();
    open();
    expect(document.activeElement).toBe(query());
    // The menu goes on animating out and is then removed.
    menu.remove();
    await nextFrame();
    expect(document.activeElement).toBe(query());
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.activeElement).toBe(note());
    rerender(<Shell />);
  });

  it('finds the note again when what had focus has gone', () => {
    render(<Shell />);
    note().focus();
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Drop note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Second note' }));
  });

  it('keeps the caret in the field when a row is pressed', () => {
    render(<Shell startOpen />);
    const pressed = fireEvent.mouseDown(screen.getByText('Row'));
    // A default that's been prevented means the browser moves no focus.
    expect(pressed).toBe(false);
    expect(document.activeElement).toBe(query());
  });
});
