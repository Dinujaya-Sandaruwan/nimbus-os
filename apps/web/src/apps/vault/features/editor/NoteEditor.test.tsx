import { undo } from '@codemirror/commands';
import { EditorView, runScopeHandlers } from '@codemirror/view';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import { PreviewContext } from '../../shared/preview';
import type { NoteTarget, VaultNavigator } from '../../shared/types';

import { NoteEditor, type NoteEditorHandle, type NoteEditorProps } from './NoteEditor';
import { stubEditorLayout, typeInEditor } from './testing';

beforeAll(stubEditorLayout);
beforeEach(() => localStorage.clear());
afterEach(cleanup);

let sessions = 0;

const propsFor = (text: string, sessionKey: string): NoteEditorProps => ({
  text,
  sessionKey,
  onChange: () => undefined,
  notes: ['Plan.md', 'Other.md'],
  rel: 'Note.md',
  root: '/v',
  io: { read: () => Promise.resolve(new Uint8Array()) },
  index: {
    subscribe: () => () => undefined,
    textOf: () => null,
    getSnapshot: () => ({}) as ReturnType<VaultIndex['getSnapshot']>,
  },
  nav: {} as VaultNavigator,
  resolve: () => null,
  listed: true,
});

const content = () => screen.getByRole('textbox', { name: 'Note text' });

function viewOf() {
  const view = EditorView.findFromDOM(content());
  if (!view) throw new Error('No editor');
  return view;
}

const doc = () => viewOf().state.doc.toString();

function show(text: string, extra: Partial<NoteEditorProps> = {}) {
  const onChange = vi.fn();
  const props = propsFor(text, `test-${String(++sessions)}`);
  const result = render(<NoteEditor {...props} onChange={onChange} {...extra} />);
  return {
    ...result,
    onChange,
    props,
    update: (next: Partial<NoteEditorProps>) =>
      result.rerender(<NoteEditor {...props} onChange={onChange} {...next} />),
  };
}

/** The whole loop: what's typed goes to the store and comes back as the text prop. */
function Controlled({ initial, onChange }: { initial: string; onChange: (text: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <NoteEditor
      {...propsFor(text, `test-${String(++sessions)}`)}
      onChange={(next) => {
        setText(next);
        onChange(next);
      }}
    />
  );
}

/** Keys go through CM's own handlers, since jsdom has no real input to send them to. */
function press(init: KeyboardEventInit) {
  return runScopeHandlers(viewOf(), new KeyboardEvent('keydown', init), 'editor');
}

const caretAtEnd = () => {
  const view = viewOf();
  view.dispatch({ selection: { anchor: view.state.doc.length } });
};

describe('NoteEditor', () => {
  it('takes the focus, unless the note’s title is being typed', () => {
    show('text');
    expect(document.activeElement).toBe(content());
    cleanup();

    const title = document.createElement('textarea');
    title.setAttribute('data-note-title', '');
    document.body.append(title);
    title.focus();
    show('text');
    expect(document.activeElement).toBe(title);
    title.remove();
  });

  it('is a labelled text box holding the note', () => {
    show('hello');
    expect(doc()).toBe('hello');
  });

  it('reports what is typed', () => {
    const { onChange } = show('');
    typeInEditor(content(), 'hello');
    expect(onChange).toHaveBeenLastCalledWith('hello');
  });

  it('takes in a change from outside without reporting it back or adding it to undo', () => {
    const { onChange, update } = show('first');
    typeInEditor(content(), 'typed');
    onChange.mockClear();

    update({ text: 'from disk' });
    expect(doc()).toBe('from disk');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps undo working after an outside change', () => {
    const { update } = show('one');
    const view = viewOf();
    view.dispatch({ changes: { from: 3, insert: ' two' }, userEvent: 'input.type' });
    update({ text: 'one two\nfrom disk' });
    expect(doc()).toBe('one two\nfrom disk');

    undo(view);
    expect(doc()).toBe('one\nfrom disk');
  });

  it('ignores its own older text coming back after more has been typed', () => {
    const { update } = show('');
    typeInEditor(content(), 'a');
    typeInEditor(content(), 'ab');
    update({ text: 'a' });
    expect(doc()).toBe('ab');
    update({ text: 'ab' });
    expect(doc()).toBe('ab');
  });

  it('follows the store through a whole round of typing', () => {
    const onChange = vi.fn();
    render(<Controlled initial="" onChange={onChange} />);
    act(() => typeInEditor(content(), 'typed'));
    expect(onChange).toHaveBeenLastCalledWith('typed');
    expect(doc()).toBe('typed');
  });

  it('brings back undo history when the tab comes back', () => {
    const { unmount, props } = show('start');
    viewOf().dispatch({ changes: { from: 5, insert: ' more' }, userEvent: 'input.type' });
    unmount();

    render(<NoteEditor {...props} text="start more" />);
    expect(doc()).toBe('start more');
    undo(viewOf());
    expect(doc()).toBe('start');
  });

  it('takes in what changed on disk while the tab was away, keeping its history', () => {
    const { unmount, props } = show('start');
    viewOf().dispatch({ changes: { from: 5, insert: ' more' }, userEvent: 'input.type' });
    unmount();

    render(<NoteEditor {...props} text={'start more\nnew'} />);
    expect(doc()).toBe('start more\nnew');
  });

  it('switches to plain markdown and remembers that for the next note', () => {
    const handle = createRef<NoteEditorHandle>();
    const onSourceMode = vi.fn();
    show('**bold**', { handle, onSourceMode });
    expect(onSourceMode).toHaveBeenLastCalledWith(false);
    expect(viewOf().dom.classList.contains('cm-vLive')).toBe(true);

    act(() => handle.current?.run('source'));
    expect(onSourceMode).toHaveBeenLastCalledWith(true);
    expect(viewOf().dom.classList.contains('cm-vSource')).toBe(true);
    expect(content().querySelector('.cm-vStrong')).toBeNull();
    cleanup();

    show('next', { onSourceMode });
    expect(viewOf().dom.classList.contains('cm-vSource')).toBe(true);
    expect(onSourceMode).toHaveBeenLastCalledWith(true);
  });

  it('toggles Source from the keyboard', () => {
    const onSourceMode = vi.fn();
    show('text', { onSourceMode });
    act(() => {
      press({ key: 'E', keyCode: 69, ctrlKey: true, shiftKey: true });
    });
    expect(onSourceMode).toHaveBeenLastCalledWith(true);
  });

  it('does what’s asked of it from outside, and keeps the keys', () => {
    const onChange = vi.fn();
    const handle = createRef<NoteEditorHandle>();
    render(
      <NoteEditor
        {...propsFor('text', `test-${String(++sessions)}`)}
        onChange={onChange}
        handle={handle}
      />,
    );
    act(() => handle.current?.run('task'));
    expect(onChange).toHaveBeenLastCalledWith('- [ ] text');
    expect(document.activeElement).toBe(content());

    act(() => handle.current?.run('find'));
    expect(document.querySelector('.cm-vFind')).not.toBeNull();
    expect(document.activeElement?.closest('.cm-vFind')).not.toBeNull();
  });

  it('does as it appears what was asked for before there was a view', () => {
    render(
      <NoteEditor {...propsFor('text', `test-${String(++sessions)}`)} takeAction={() => 'find'} />,
    );
    expect(document.querySelector('.cm-vFind')).not.toBeNull();
    expect(document.activeElement?.closest('.cm-vFind')).not.toBeNull();
  });

  it('continues a list on Enter', () => {
    const { onChange } = show('- item');
    caretAtEnd();
    expect(press({ key: 'Enter' })).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith('- item\n- ');
  });

  it('indents on Tab rather than moving focus away', () => {
    const { onChange } = show('- item');
    caretAtEnd();
    expect(press({ key: 'Tab' })).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith('\t- item');
  });

  it('makes the selection bold', () => {
    const { onChange } = show('word');
    viewOf().dispatch({ selection: { anchor: 0, head: 4 } });
    press({ key: 'b', ctrlKey: true });
    expect(onChange).toHaveBeenLastCalledWith('**word**');
  });

  it('opens find', () => {
    show('word');
    press({ key: 'f', ctrlKey: true });
    expect(viewOf().dom.querySelector('.cm-vFind')).not.toBeNull();
  });

  it('jumps to the target it is given, once per link followed', () => {
    const { update } = show('intro\n\n## Second\n\nbody');
    const target: NoteTarget = { heading: 'Second' };
    update({ target });
    const line = () => viewOf().state.doc.lineAt(viewOf().state.selection.main.head).number;
    expect(line()).toBe(3);

    viewOf().dispatch({ selection: { anchor: 0 } });
    update({ target });
    expect(line()).toBe(1);
  });
});

describe('writing in from outside', () => {
  it('puts text at the caret, as one step undo takes back', () => {
    const handle = createRef<NoteEditorHandle>();
    const { onChange } = show('one two');
    cleanup();
    const props = propsFor('one two', `test-${String(++sessions)}`);
    render(<NoteEditor {...props} onChange={onChange} handle={handle} />);
    act(() => {
      viewOf().dispatch({ selection: { anchor: 3 } });
      handle.current?.edit((text, { from, to }) => {
        expect(text).toBe('one two');
        expect(from).toBe(3);
        return [{ from, to, insert: ' and' }];
      });
    });
    expect(doc()).toBe('one and two');
    expect(viewOf().state.selection.main.head).toBe(7);
    expect(onChange).toHaveBeenLastCalledWith('one and two');
    act(() => {
      undo(viewOf());
    });
    expect(doc()).toBe('one two');
  });

  it('says when the caret is in code, and leaves it where it’s told', () => {
    const handle = createRef<NoteEditorHandle>();
    const text = 'a\n```\nb\n```\nc';
    const props = propsFor(text, `test-${String(++sessions)}`);
    render(<NoteEditor {...props} handle={handle} />);
    act(() => {
      viewOf().dispatch({ selection: { anchor: 7 } });
      handle.current?.edit((_, { code }) => {
        expect(code).toEqual({ from: 2, to: 11, closed: true });
        return [
          { from: 0, to: 0, insert: 'top\n' },
          { from: 12, to: 12, insert: 'X\n', tail: 1 },
        ];
      });
    });
    expect(doc()).toBe('top\na\n```\nb\n```\nX\nc');
    expect(viewOf().state.selection.main.head).toBe(doc().indexOf('X') + 1);
  });
});

describe('telling the outline where the reading is', () => {
  it('reports as it starts and as it scrolls', () => {
    const onTopLine = vi.fn();
    const props = propsFor('# One\n\ntext', `test-${String(++sessions)}`);
    render(<NoteEditor {...props} onTopLine={onTopLine} />);
    expect(onTopLine).toHaveBeenCalledWith(0);
    onTopLine.mockClear();
    fireEvent.scroll(viewOf().scrollDOM);
    expect(onTopLine).toHaveBeenCalledWith(0);
  });

  describe('resting on a link', () => {
    const previews = { show: vi.fn(), leave: vi.fn(), cancel: vi.fn() };

    function wiki(text: string, resolve: (target: string) => string | null) {
      render(
        <PreviewContext.Provider value={previews}>
          <NoteEditor {...propsFor(text, `test-${String(++sessions)}`)} resolve={resolve} />
        </PreviewContext.Provider>,
      );
      return document.querySelector('.cm-vWiki');
    }

    beforeEach(() => vi.clearAllMocks());

    it('previews the note, going where the link says', () => {
      const link = wiki('first\n\nsee [[Plan#Part]] here', () => 'Plan.md');
      if (!link) throw new Error('No link drawn');
      fireEvent.mouseOver(link);
      expect(previews.show).toHaveBeenCalledWith(link, 'Plan.md', { heading: 'Part', block: null });
      fireEvent.mouseOut(link, { relatedTarget: document.body });
      expect(previews.leave).toHaveBeenCalledTimes(1);
    });

    it('stays out of the way of a selection and of the click', () => {
      const link = wiki('first\n\nsee [[Plan]] here', () => 'Plan.md');
      if (!link) throw new Error('No link drawn');
      fireEvent.mouseOver(link, { buttons: 1 });
      expect(previews.show).not.toHaveBeenCalled();
      fireEvent.mouseDown(link, { button: 0 });
      expect(previews.cancel).toHaveBeenCalledTimes(1);
    });

    it('has nothing to show for a link to nowhere', () => {
      const link = wiki('first\n\nsee [[Plan]] here', () => null);
      if (!link) throw new Error('No link drawn');
      fireEvent.mouseOver(link);
      expect(previews.show).not.toHaveBeenCalled();
    });
  });
});
