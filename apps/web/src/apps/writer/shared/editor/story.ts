import { keymap } from 'prosemirror-keymap';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, type Plugin, type Transaction } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from 'react';

import { docAttrs } from '../model/document';

import { useWriter, useWriterStore, type WriterStore } from './store';

/**
 * The plugins a story (a header, footer or note) is edited with: the
 * body's own, handed down by the app so lists, tabs and shortcuts work
 * there as in the body.
 */
export const StoryPlugins = createContext<() => Plugin[]>(() => []);

/**
 * Where a story typed apart from the body is kept in it: a document
 * attribute for headers and footers, a note's attributes for a note.
 */
export interface StorySource<K> {
  /** The story as a document of its own, to type in. */
  doc: (body: PMNode) => PMNode;
  /** What the body keeps of this story alone, to tell its own edits from others'. */
  own: (body: PMNode) => unknown;
  /** All the story changes in the body, to make closing it one step to undo. */
  kept: (body: PMNode) => K;
  /** `kept` with the story as typed in it. */
  merge: (kept: K, story: PMNode) => K;
  /** Puts what's kept back in the body. */
  put: (tr: Transaction, kept: K) => Transaction;
}

/** What was kept when the story opened, to make closing it one step to undo. */
function settle<K>(store: WriterStore, source: StorySource<K>, before: K): void {
  const writer = store.getState();
  const after = source.kept(writer.editor.doc);
  if (after === before) return;
  writer.apply(source.put(writer.editor.tr, before).setMeta('addToHistory', false));
  const now = store.getState();
  now.apply(source.put(now.editor.tr, after));
}

/**
 * Mounts an editor for a story in `mount`. What's typed is copied into the
 * body as it's typed, outside the undo history; closing the story makes it
 * one step to undo. `onClosed`, which must keep its identity as `source`
 * does, runs when it's closed rather than swapped for another story, before
 * the body takes the focus back.
 */
export function useStoryEditor<K>(
  mount: RefObject<HTMLElement | null>,
  source: StorySource<K>,
  onClosed?: (store: WriterStore) => void,
): RefObject<EditorView | null> {
  const store = useWriterStore();
  const view = useRef<EditorView | null>(null);
  const plugins = useContext(StoryPlugins);
  // The story as this editor last wrote it into the body, to tell its own edits from others'.
  const written = useRef<unknown>(null);

  useLayoutEffect(() => {
    const host = mount.current;
    if (!host) return;
    const writer = store.getState();
    const before = source.kept(writer.editor.doc);
    written.current = source.own(writer.editor.doc);
    const escape = keymap({
      Escape: () => {
        store.getState().set({ storyName: null });
        return true;
      },
    });
    const editor: EditorView = new EditorView(host, {
      state: EditorState.create({
        doc: source.doc(writer.editor.doc),
        plugins: [escape, ...plugins()],
      }),
      attributes: { class: 'w-body w-story', spellcheck: 'false' },
      dispatchTransaction: (tr) => {
        const current = store.getState();
        current.applyStory(tr);
        if (!tr.docChanged) return;
        const kept = source.merge(source.kept(current.editor.doc), editor.state.doc);
        const sync = source.put(current.editor.tr, kept).setMeta('addToHistory', false);
        written.current = source.own(sync.doc);
        current.apply(sync);
      },
    });
    view.current = editor;
    writer.set({ story: editor, storyState: editor.state });
    editor.focus();
    return () => {
      store.getState().set({ story: null, storyState: null });
      editor.destroy();
      view.current = null;
      settle(store, source, before);
      // Closed, rather than swapped for another story: back to the body.
      const after = store.getState();
      if (after.storyName) return;
      onClosed?.(store);
      after.view?.focus();
    };
  }, [store, mount, source, plugins, onClosed]);

  // The body's styles change under the story as they're edited, so it follows them.
  const styles = useWriter((state) => docAttrs(state.editor.doc).styles);
  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor || docAttrs(editor.state.doc).styles === styles) return;
    const tr = editor.state.tr.setDocAttribute('styles', styles).setMeta('addToHistory', false);
    store.getState().applyStory(tr);
  }, [store, styles]);

  // What's kept changed by other means, e.g. a design put in from the ribbon, replaces what's shown.
  const own = useWriter((state) => source.own(state.editor.doc));
  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor || own === written.current) return;
    written.current = own;
    const { content } = source.doc(store.getState().editor.doc);
    const tr = editor.state.tr.replaceWith(0, editor.state.doc.content.size, content);
    store.getState().applyStory(tr.setMeta('addToHistory', false));
  }, [store, own, source]);

  return view;
}
