import { keymap } from 'prosemirror-keymap';
import { EditorState } from 'prosemirror-state';
import { EditorView, type NodeViewConstructor } from 'prosemirror-view';
import { useContext, useLayoutEffect, useRef } from 'react';

import { useWriterStore, type WriterStore } from '../../shared/editor/store';
import { docAttrs, type DocAttrs } from '../../shared/model/document';
import type { HeaderKind } from '../../shared/model/types';

import { storyDoc, syncStory, type Part } from './stories';
import { StoryPlugins } from './storyPlugins';

/** Page numbers where the story has PAGE and NUMPAGES fields, for the page it's on. */
function fieldViews(page: string, count: number): Record<string, NodeViewConstructor> {
  return {
    field: (node) => {
      const dom = document.createElement('span');
      const type = String(node.attrs.type);
      dom.className = 'w-field';
      dom.dataset.field = type;
      dom.textContent =
        type === 'PAGE'
          ? page
          : type === 'NUMPAGES' || type === 'SECTIONPAGES'
            ? String(count)
            : String(node.attrs.result) || '​';
      return { dom };
    },
  };
}

interface StoryProps {
  attrs: DocAttrs;
  part: Part;
  kind: HeaderKind;
  /** The page number as the page shows it, and how many pages there are. */
  page: string;
  count: number;
}

/** A header or footer as it prints on one page, not to be typed in. */
export function StoryDisplay({ attrs, part, kind, page, count }: StoryProps) {
  const mount = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const plugins = useContext(StoryPlugins);

  useLayoutEffect(() => {
    const host = mount.current;
    if (!host) return;
    const shown = new EditorView(host, {
      state: EditorState.create({ doc: storyDoc(attrs, part, kind), plugins: plugins() }),
      editable: () => false,
      attributes: { class: 'w-body w-story' },
    });
    view.current = shown;
    return () => {
      shown.destroy();
      view.current = null;
    };
    // Made once for its plugins; the effects below keep it up to date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plugins]);

  useLayoutEffect(() => {
    const shown = view.current;
    if (!shown) return;
    const doc = storyDoc(attrs, part, kind);
    if (!doc.eq(shown.state.doc))
      shown.updateState(EditorState.create({ doc, plugins: shown.state.plugins }));
  }, [attrs, part, kind]);

  useLayoutEffect(() => {
    view.current?.setProps({ nodeViews: fieldViews(page, count) });
  }, [page, count]);

  return <div ref={mount} />;
}

/** The body's headers or footers as they were, to make closing the story one step to undo. */
function settle(store: WriterStore, part: Part, before: DocAttrs[Part]): void {
  const writer = store.getState();
  const after = docAttrs(writer.editor.doc)[part];
  if (after === before) return;
  writer.apply(writer.editor.tr.setDocAttribute(part, before).setMeta('addToHistory', false));
  const now = store.getState();
  now.apply(now.editor.tr.setDocAttribute(part, after));
}

/**
 * A header or footer being typed in. What's typed shows on every page
 * with the same header as it's typed; closing it is one step to undo.
 */
export function StoryEditor({ attrs, part, kind, page, count }: StoryProps) {
  const store = useWriterStore();
  const mount = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const plugins = useContext(StoryPlugins);
  // The story as this editor last wrote it into the body, to tell its own edits from others'.
  const written = useRef<unknown>(null);

  useLayoutEffect(() => {
    const host = mount.current;
    if (!host) return;
    const writer = store.getState();
    const before = docAttrs(writer.editor.doc)[part];
    written.current = before[kind];
    const escape = keymap({
      Escape: () => {
        store.getState().set({ storyName: null });
        return true;
      },
    });
    const editor: EditorView = new EditorView(host, {
      state: EditorState.create({
        doc: storyDoc(docAttrs(writer.editor.doc), part, kind),
        plugins: [escape, ...plugins()],
      }),
      attributes: { class: 'w-body w-story', spellcheck: 'true' },
      dispatchTransaction: (tr) => {
        const current = store.getState();
        current.applyStory(tr);
        if (!tr.docChanged) return;
        const sync = syncStory(current.editor, part, kind, editor.state.doc);
        written.current = docAttrs(sync.doc)[part][kind];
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
      settle(store, part, before);
      // Closed, rather than swapped for another page's: back to the body.
      const after = store.getState();
      if (after.storyName) return;
      if (after.tab === 'header-footer') after.set({ tab: 'home' });
      after.view?.focus();
    };
  }, [store, part, kind, plugins]);

  // The body's styles change under the story as they're edited, so it follows them.
  const styles = attrs.styles;
  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor || docAttrs(editor.state.doc).styles === styles) return;
    const tr = editor.state.tr.setDocAttribute('styles', styles).setMeta('addToHistory', false);
    store.getState().applyStory(tr);
  }, [store, styles]);

  // A design put in from the ribbon, or page numbers taken out, replace what's shown.
  const stored = attrs[part][kind];
  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor || stored === written.current) return;
    written.current = stored;
    const { content } = storyDoc(attrs, part, kind);
    const tr = editor.state.tr.replaceWith(0, editor.state.doc.content.size, content);
    store.getState().applyStory(tr.setMeta('addToHistory', false));
    // Only the story's content is compared: attrs changing alone mustn't re-run this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, stored, part, kind]);

  useLayoutEffect(() => {
    view.current?.setProps({ nodeViews: fieldViews(page, count) });
  }, [page, count]);

  return <div ref={mount} />;
}
