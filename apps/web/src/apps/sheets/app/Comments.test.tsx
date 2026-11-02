import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuAction } from '@/shell/menu/types';
import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import {
  DeleteCommentsButton,
  NewCommentButton,
  ShowCommentsButton,
  StepCommentButton,
} from '../features/notes';
import { cellName } from '../shared/model/address';
import { DEFAULT_PERMISSIONS } from '../shared/model/protection';
import { useSheetsOptions } from '../shared/store/options';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { PaneHost } from './PaneHost';
import { SheetGrid } from './SheetGrid';

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

/** Cells are 64 by 20 pixels from the grid's corner. */
function setup() {
  useSheetsOptions.setState({ userName: 'Ada' });
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 800, height: 400 } });
  render(
    <WindowContext.Provider value={{ id: 'test' } as WindowHandle}>
      <SheetsContext.Provider value={store}>
        <NewCommentButton />
        <DeleteCommentsButton />
        <StepCommentButton direction={-1} />
        <StepCommentButton direction={1} />
        <ShowCommentsButton />
        <PaneHost />
        <SheetGrid />
      </SheetsContext.Provider>
    </WindowContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  return { store, sheet, grid: screen.getByRole('grid') };
}

const at = (row: number, col: number) => ({ clientX: col * 64 + 10, clientY: row * 20 + 10 });

function item(label: string): MenuAction {
  const found = useContextMenu
    .getState()
    .menu?.entries.filter(isAction)
    .find((entry) => entry.label === label);
  if (!found) throw new Error(`No menu item ${label}`);
  return found;
}

/** Types `text` in the open card's box and posts it with Ctrl+Enter. */
function post(label: string, text: string) {
  const box = screen.getByLabelText(label);
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true });
}

describe('comments', () => {
  it('starts a thread with Ctrl+Shift+F2 and replies to it', () => {
    const { store, sheet, grid } = setup();
    fireEvent.keyDown(grid, { key: 'F2', ctrlKey: true, shiftKey: true });
    expect(screen.getByRole('dialog', { name: 'New comment' })).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Post' }).disabled).toBe(true);
    post('Start a conversation', 'Is this right?');
    const [thread] = sheet().comments ?? [];
    expect(thread).toMatchObject({
      row: 0,
      col: 0,
      posts: [{ author: 'Ada', text: 'Is this right?' }],
    });
    expect(thread?.posts[0]?.id).toMatch(/^\{/);
    expect(document.querySelector('[data-comment-mark="0,0"]')).toBeTruthy();

    post('Reply', 'Yes');
    expect(sheet().comments?.[0]?.posts.map((each) => each.text)).toEqual([
      'Is this right?',
      'Yes',
    ]);
    expect(screen.getAllByRole('article').map((each) => each.getAttribute('aria-label'))).toEqual([
      'Comment by Ada',
      'Comment by Ada',
    ]);

    act(() => store.getState().undo());
    expect(sheet().comments?.[0]?.posts).toHaveLength(1);
    fireEvent.keyDown(screen.getByLabelText('Reply'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a thread on hover without letting it be typed in', () => {
    const { store, sheet, grid } = setup();
    act(() => store.getState().select(cellSelection(2, 1)));
    fireEvent.click(screen.getByRole('button', { name: /^New Comment/ }));
    post('Start a conversation', 'Look');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sheet().comments).toHaveLength(1);
    act(() => store.getState().select(cellSelection(0, 0)));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.pointerMove(grid, at(2, 1));
    expect(screen.getByRole('dialog', { name: 'Comment thread' }).textContent).toContain('Look');
    expect(screen.queryByLabelText('Reply')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resolve thread' })).toBeNull();
    fireEvent.pointerMove(grid, at(5, 5));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('resolves, reopens, edits and deletes posts in an open thread', () => {
    const { sheet, grid } = setup();
    fireEvent.keyDown(grid, { key: 'F2', ctrlKey: true, shiftKey: true });
    post('Start a conversation', 'First');
    post('Reply', 'Second');

    fireEvent.click(screen.getByRole('button', { name: 'Resolve thread' }));
    expect(sheet().comments?.[0]?.resolved).toBe(true);
    expect(screen.queryByLabelText('Reply')).toBeNull();
    expect(screen.getByText('Resolved')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reopen thread' }));
    expect(sheet().comments?.[0]?.resolved).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: 'Edit reply' }));
    post('Edit text', 'Second, edited');
    expect(sheet().comments?.[0]?.posts[1]?.text).toBe('Second, edited');

    fireEvent.click(screen.getByRole('button', { name: 'Delete reply' }));
    expect(sheet().comments?.[0]?.posts.map((each) => each.text)).toEqual(['First']);
    fireEvent.click(screen.getByRole('button', { name: 'Delete thread' }));
    expect(sheet().comments).toEqual([]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('works from the right-click menu, and keeps notes and comments to separate cells', () => {
    const { store, sheet, grid } = setup();
    fireEvent.contextMenu(grid);
    act(() => item('New Comment').onSelect?.());
    post('Start a conversation', 'Hi');
    fireEvent.keyDown(screen.getByLabelText('Reply'), { key: 'Escape' });

    fireEvent.contextMenu(grid);
    expect(() => item('New Note')).toThrow();
    act(() => item('Reply to Comment').onSelect?.());
    expect(screen.getByLabelText('Reply')).toBeTruthy();
    fireEvent.keyDown(screen.getByLabelText('Reply'), { key: 'Escape' });
    fireEvent.keyDown(grid, { key: 'F2', shiftKey: true });
    expect(screen.queryByLabelText('Note text')).toBeNull();

    fireEvent.contextMenu(grid);
    act(() => item('Delete Comment').onSelect?.());
    expect(sheet().comments).toEqual([]);

    act(() => store.getState().select(cellSelection(1, 0)));
    fireEvent.keyDown(grid, { key: 'F2', shiftKey: true });
    fireEvent.blur(screen.getByLabelText('Note text'));
    fireEvent.contextMenu(grid);
    expect(() => item('New Comment')).toThrow();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /^New Comment/ }).disabled).toBe(
      true,
    );
  });

  it('steps through threads and deletes the selection’s with Review’s buttons', () => {
    const { store, sheet, grid } = setup();
    for (const [row, col] of [
      [4, 1],
      [0, 2],
    ] as const) {
      act(() => store.getState().select(cellSelection(row, col)));
      fireEvent.keyDown(grid, { key: 'F2', ctrlKey: true, shiftKey: true });
      post('Start a conversation', `At ${String(row)},${String(col)}`);
    }
    act(() => store.getState().select(cellSelection(0, 0)));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Next Comment/ }));
    expect(store.getState().selection.active).toMatchObject({ row: 0, col: 2 });
    expect(screen.getByLabelText('Reply')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Next Comment/ }));
    expect(store.getState().selection.active).toMatchObject({ row: 4, col: 1 });
    fireEvent.click(screen.getByRole('button', { name: /^Previous Comment/ }));
    expect(store.getState().selection.active).toMatchObject({ row: 0, col: 2 });

    const remove = screen.getByRole<HTMLButtonElement>('button', { name: 'Delete' });
    expect(remove.disabled).toBe(false);
    fireEvent.click(remove);
    expect(sheet().comments?.map((each) => each.row)).toEqual([4]);
    expect(remove.disabled).toBe(true);
  });

  it('leaves comments alone on a protected sheet', () => {
    const { sheet, grid } = setup();
    fireEvent.keyDown(grid, { key: 'F2', ctrlKey: true, shiftKey: true });
    post('Start a conversation', 'Kept');
    fireEvent.keyDown(screen.getByLabelText('Reply'), { key: 'Escape' });
    sheet().protection = { allow: { ...DEFAULT_PERMISSIONS } };
    fireEvent.keyDown(grid, { key: 'F2', ctrlKey: true, shiftKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.contextMenu(grid);
    expect(item('Delete Comment').disabled).toBe(true);
  });

  it('lists the sheet’s threads in the Comments pane', () => {
    const { store, sheet, grid } = setup();
    const show = screen.getByRole('button', { name: 'Show Comments' });
    fireEvent.click(show);
    expect(screen.getByText('No comments')).toBeTruthy();
    for (const [row, col] of [
      [3, 0],
      [1, 2],
    ] as const) {
      act(() => store.getState().select(cellSelection(row, col)));
      fireEvent.keyDown(grid, { key: 'F2', ctrlKey: true, shiftKey: true });
      post('Start a conversation', `At ${cellName(row, col)}`);
      fireEvent.keyDown(within(screen.getByRole('dialog')).getByLabelText('Reply'), {
        key: 'Escape',
      });
    }
    const cards = screen.getAllByRole('region', { name: /^Comments on/ });
    expect(cards.map((each) => each.getAttribute('aria-label'))).toEqual([
      'Comments on C2',
      'Comments on A4',
    ]);

    fireEvent.click(within(cards[1]!).getByRole('button', { name: 'A4' }));
    expect(store.getState().selection.active).toMatchObject({ row: 3, col: 0 });
    expect(screen.queryByRole('dialog')).toBeNull();
    const reply = within(cards[1]!).getByLabelText('Reply');
    fireEvent.change(reply, { target: { value: 'From the pane' } });
    fireEvent.keyDown(reply, { key: 'Enter', ctrlKey: true });
    expect(sheet().comments?.find((each) => each.row === 3)?.posts).toHaveLength(2);

    fireEvent.click(within(cards[1]!).getByRole('button', { name: 'Delete thread' }));
    expect(screen.getAllByRole('region', { name: /^Comments on/ })).toHaveLength(1);
    fireEvent.click(show);
    expect(screen.queryByText('Comments on C2')).toBeNull();
    expect(store.getState().pane).toBeNull();
  });
});
