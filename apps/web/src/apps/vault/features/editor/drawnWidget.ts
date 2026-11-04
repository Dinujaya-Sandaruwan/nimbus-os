import type { EditorState, TransactionSpec } from '@codemirror/state';
import { WidgetType, type EditorView } from '@codemirror/view';

import type { Drawn, DrawnContext, DrawnPart } from '../../shared/blockDrawer';
import { parseFrontmatter, type PropertyValue } from '../../shared/markdown/frontmatter';
import { setProperty } from '../../shared/markdown/setProperty';

import { editorEnv } from './env';
import { footnoteNumbersOf } from './footnotes';
import { frontmatterOf } from './syntax';
import { toggleTaskAt } from './widgets';

const LINE_HEIGHT = 26;
const FRAME_HEIGHT = 28;

/** What's in a drawn block to use, rather than a place to put the caret. */
const INTERACTIVE =
  'a,button,summary,input,textarea,select,label,img,video,audio,[role="button"],[data-note-target]';

/** Room along a box's bottom for its scrollbar, including one that floats over its content. */
const SCROLLBAR_BAND = 16;

/** A press on the scrollbar of a wide diagram or formula is for scrolling, not for the caret. */
function isOnSideScrollbar(event: Event) {
  const { target } = event;
  if (!(event instanceof MouseEvent) || !(target instanceof Element)) return false;
  if (target.scrollWidth <= target.clientWidth) return false;
  if (!/auto|scroll/.test(getComputedStyle(target).overflowX)) return false;
  return event.clientY >= target.getBoundingClientRect().bottom - SCROLLBAR_BAND;
}

/** A property set to a new value, as a change to only what differs, for the caret and undo. */
export function propertyChange(
  state: EditorState,
  index: number,
  value: PropertyValue,
): TransactionSpec | null {
  const block = frontmatterOf(state.doc);
  if (!block) return null;
  const before = state.sliceDoc(0, block.to);
  const after = setProperty(before, index, value);
  if (after === before) return null;
  let from = 0;
  while (before[from] === after[from]) from++;
  let end = 0;
  while (
    end < before.length - from &&
    end < after.length - from &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end++;
  }
  return {
    changes: { from, to: before.length - end, insert: after.slice(from, after.length - end) },
    userEvent: 'input',
  };
}

const held = new WeakMap<HTMLElement, { drawn: Drawn; observer: ResizeObserver | null }>();

/**
 * Part of a note drawn by the reader, in place of its source: a callout, raw HTML or the
 * properties. Its height settles after the fact, so the editor is told when it does.
 */
export class DrawnWidget extends WidgetType {
  constructor(
    readonly kind: 'blocks' | 'properties',
    readonly source: string,
    readonly listed: boolean,
    readonly footnoteKey: string,
  ) {
    super();
  }
  override eq(other: DrawnWidget) {
    return (
      other.kind === this.kind &&
      other.source === this.source &&
      other.listed === this.listed &&
      other.footnoteKey === this.footnoteKey
    );
  }
  private part(view: EditorView, dom: () => HTMLElement): DrawnPart {
    if (this.kind === 'properties') {
      return {
        kind: 'properties',
        frontmatter: parseFrontmatter(this.source.split('\n')) ?? { properties: [], endLine: 0 },
        onChange: (index, value) => {
          const change = propertyChange(view.state, index, value);
          if (change) view.dispatch(change);
        },
      };
    }
    return {
      kind: 'blocks',
      source: this.source,
      onToggleTask: (line) => {
        const { doc } = view.state;
        const first = doc.lineAt(view.posAtDOM(dom())).number;
        if (first + line > doc.lines) return;
        const change = toggleTaskAt(view.state, doc.line(first + line).from);
        if (change) view.dispatch(change);
      },
    };
  }
  private context(view: EditorView): DrawnContext {
    return {
      listed: this.listed,
      previews: view.state.facet(editorEnv).current?.previews ?? null,
      scroller: view.scrollDOM,
      footnotes: footnoteNumbersOf(view.state.doc),
    };
  }
  toDOM(view: EditorView) {
    const host = document.createElement('div');
    host.className = `cm-vDrawn cm-vDrawn-${this.kind}`;
    const draw = view.state.facet(editorEnv).current?.draw;
    if (draw) {
      const drawn = draw(
        host,
        this.part(view, () => host),
        this.context(view),
      );
      const observer =
        typeof ResizeObserver === 'undefined'
          ? null
          : new ResizeObserver(() => {
              view.requestMeasure();
            });
      observer?.observe(host);
      held.set(host, { drawn, observer });
    }
    return host;
  }
  /** Drawn over rather than replaced, so an edit from inside it keeps the focus there. */
  override updateDOM(dom: HTMLElement, view: EditorView) {
    const parts = held.get(dom);
    if (!parts || !dom.classList.contains(`cm-vDrawn-${this.kind}`)) return false;
    parts.drawn.update(
      this.part(view, () => dom),
      this.context(view),
    );
    return true;
  }
  override destroy(dom: HTMLElement) {
    const parts = held.get(dom);
    parts?.observer?.disconnect();
    parts?.drawn.destroy();
    held.delete(dom);
  }
  override get estimatedHeight() {
    return this.source.split('\n').length * LINE_HEIGHT + FRAME_HEIGHT;
  }
  override ignoreEvent(event: Event) {
    if (this.kind === 'properties') return true;
    if (isOnSideScrollbar(event)) return true;
    return event.target instanceof Element && event.target.closest(INTERACTIVE) !== null;
  }
}
