import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CommandPalette } from './CommandPalette';
import { command } from './commands';

Element.prototype.scrollIntoView = vi.fn();
afterEach(cleanup);

function setup() {
  const onRun = vi.fn();
  const onClose = vi.fn();
  const graph = command('View: Graph', vi.fn(), { shortcut: '⌥⇧G' });
  const sidebar = command('View: Sidebar', vi.fn(), { checked: true });
  const back = command('Go: Back', vi.fn());
  render(
    <CommandPalette
      commands={[back, graph, sidebar]}
      recents={['View: Sidebar']}
      onRun={onRun}
      onClose={onClose}
    />,
  );
  return { onRun, onClose, graph, sidebar, back, input: screen.getByLabelText('Command name') };
}

describe('CommandPalette', () => {
  it('opens on what was run lately, showing shortcuts and ticks', () => {
    const { sidebar } = setup();
    const rows = screen.getAllByRole('option');
    expect(rows[0]).toHaveTextContent(sidebar.name);
    expect(rows[0]).toHaveAttribute('aria-selected', 'true');
    expect(rows[0]?.querySelector('[aria-label="On"]')).not.toBeNull();
    expect(screen.getByRole('option', { name: /Graph/ })).toHaveTextContent('⌥⇧G');
  });

  it('narrows as you type and highlights the letters that matched', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'grph' } });
    const rows = screen.getAllByRole('option');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.querySelectorAll('mark').length).toBeGreaterThan(0);
  });

  it('runs the picked command on Enter, moved to with the arrow keys', () => {
    const { input, onRun, graph } = setup();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRun).toHaveBeenCalledWith(expect.objectContaining({ id: graph.id }));
  });

  it('runs a command on click', () => {
    const { onRun, graph } = setup();
    fireEvent.click(screen.getByRole('option', { name: /Graph/ }));
    expect(onRun).toHaveBeenCalledWith(expect.objectContaining({ id: graph.id }));
  });

  it('says when nothing matches, and Enter then does nothing', () => {
    const { input, onRun } = setup();
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(screen.getByText('No commands match')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRun).not.toHaveBeenCalled();
  });

  it('picks a row when the mouse moves over it, and not when it’s still under the box', () => {
    const { input, onRun, sidebar, back } = setup();
    const row = screen.getByRole('option', { name: /Back/ });
    // What a browser sends when the box appears under a mouse that hasn't moved.
    fireEvent.mouseMove(row, { screenX: 10, screenY: 10 });
    fireEvent.mouseMove(row, { screenX: 10, screenY: 10 });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRun).toHaveBeenLastCalledWith(expect.objectContaining({ id: sidebar.id }));

    fireEvent.mouseMove(row, { screenX: 11, screenY: 10 });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRun).toHaveBeenLastCalledWith(expect.objectContaining({ id: back.id }));
  });

  it('closes on Escape', () => {
    const { input, onClose } = setup();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('hands focus back to where it was when it goes away', () => {
    const before = document.createElement('button');
    document.body.append(before);
    before.focus();
    const { unmount } = render(
      <CommandPalette commands={[]} recents={[]} onRun={vi.fn()} onClose={vi.fn()} />,
    );
    expect(document.activeElement).not.toBe(before);
    unmount();
    expect(document.activeElement).toBe(before);
    before.remove();
  });
});
