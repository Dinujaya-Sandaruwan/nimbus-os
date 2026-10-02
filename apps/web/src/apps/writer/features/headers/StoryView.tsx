import { EditorState } from 'prosemirror-state';
import { EditorView, type NodeViewConstructor } from 'prosemirror-view';
import { useContext, useLayoutEffect, useMemo, useRef } from 'react';

import { StoryPlugins, useStoryEditor } from '../../shared/editor/story';
import type { WriterStore } from '../../shared/editor/store';
import type { DocAttrs } from '../../shared/model/document';
import type { HeaderKind } from '../../shared/model/types';

import { headerSource, storyDoc, type Part } from './stories';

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

/** Closing a header or footer leaves the Header & Footer tab. */
function leaveTab(store: WriterStore) {
  const writer = store.getState();
  if (writer.tab === 'header-footer') writer.set({ tab: 'home' });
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

/**
 * A header or footer being typed in. What's typed shows on every page
 * with the same header as it's typed; closing it is one step to undo.
 */
export function StoryEditor({ part, kind, page, count }: StoryProps) {
  const mount = useRef<HTMLDivElement>(null);
  const source = useMemo(() => headerSource(part, kind), [part, kind]);
  const view = useStoryEditor(mount, source, leaveTab);

  useLayoutEffect(() => {
    view.current?.setProps({ nodeViews: fieldViews(page, count) });
  }, [view, page, count]);

  return <div ref={mount} />;
}
