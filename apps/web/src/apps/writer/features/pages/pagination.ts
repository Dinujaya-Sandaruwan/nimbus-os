import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';

import { RELAYOUT } from '../../shared/editor/layout';
import { docAttrs } from '../../shared/model/document';
import type { PageSetup } from '../../shared/model/types';

import { GAP_CLASS, measureBlocks, whileMeasuring } from './measure';
import { paginate, type PageGeometry } from './paginate';

/**
 * Print Layout's page flow for one EditorView. The document stays a single
 * ProseMirror view laid over a stack of page sheets; after every change the
 * view is measured and each page break is drawn by pushing what follows it
 * down to the next sheet: a block by its top margin, a line by an empty gap
 * inserted before it.
 */

/** CSS pixels per point. */
export const PX_PER_PT = 4 / 3;
/** Grey desk between one page and the next, in CSS pixels at 100%. */
export const PAGE_GAP = 16;

export function pageGeometry(page: PageSetup): PageGeometry {
  return {
    contentHeight: (page.height - page.margins.top - page.margins.bottom) * PX_PER_PT,
    pitch: page.height * PX_PER_PT + PAGE_GAP,
  };
}

export interface PlacedBreak {
  /** Before the block for `block`, or where the line starts for `line`. */
  pos: number;
  kind: 'block' | 'line';
  /** How far the break pushes what follows it down. */
  shift: number;
  /** For `block`: the top margin that puts it at the top of its page. */
  margin: number;
}

interface PaginationState {
  breaks: PlacedBreak[];
  decorations: DecorationSet;
  /** Counts `RELAYOUT` transactions, so the view knows to measure again. */
  layouts: number;
}

export const paginationKey = new PluginKey<PaginationState>('writerPagination');

const round = (value: number) => Math.round(value * 100) / 100;

function gapElement(height: number): HTMLElement {
  const el = document.createElement('span');
  el.className = GAP_CLASS;
  el.contentEditable = 'false';
  el.style.height = `${height}px`;
  return el;
}

function decorate(doc: PMNode, breaks: PlacedBreak[]): DecorationSet {
  return DecorationSet.create(
    doc,
    breaks.flatMap((cut) => {
      if (cut.kind === 'line')
        return Decoration.widget(cut.pos, () => gapElement(cut.shift), {
          side: -1,
          marks: [],
          ignoreSelection: true,
          key: `gap:${cut.shift}`,
        });
      const node = doc.nodeAt(cut.pos);
      if (!node) return [];
      return Decoration.node(cut.pos, cut.pos + node.nodeSize, {
        style: `margin-top: ${cut.margin}px`,
        'data-page-shift': String(cut.shift),
      });
    }),
  );
}

const sameBreak = (a: PlacedBreak, b: PlacedBreak) =>
  a.pos === b.pos &&
  a.kind === b.kind &&
  Math.abs(a.shift - b.shift) < 0.5 &&
  Math.abs(a.margin - b.margin) < 0.5;

const sameBreaks = (a: PlacedBreak[], b: PlacedBreak[]) =>
  a.length === b.length &&
  a.every((cut, i) => {
    const other = b[i];
    return other !== undefined && sameBreak(cut, other);
  });

/** Measures the view and works out where its pages break. */
export function layoutBreaks(view: EditorView): PlacedBreak[] {
  const width = parseFloat(getComputedStyle(view.dom).width);
  const scale = view.dom.getBoundingClientRect().width / width;
  if (!(scale > 0)) return [];
  const geometry = pageGeometry(docAttrs(view.state.doc).page);
  return whileMeasuring(view, () => {
    const blocks = measureBlocks(view, scale);
    return paginate(blocks, geometry).flatMap((cut): PlacedBreak[] => {
      const block = blocks[cut.block];
      if (!block) return [];
      if (cut.line > 0)
        return [
          { pos: block.lineStart(cut.line), kind: 'line', shift: round(cut.shift), margin: 0 },
        ];
      const previous = blocks[cut.block - 1];
      const gap = previous ? block.top - previous.bottom : 0;
      return [
        { pos: block.pos, kind: 'block', shift: round(cut.shift), margin: round(gap + cut.shift) },
      ];
    });
  });
}

/** Where the selection's head is, as a page number from 1. */
export function pageAt(state: EditorState, pos = state.selection.head): number {
  const breaks = paginationKey.getState(state)?.breaks ?? [];
  return 1 + breaks.filter((cut) => cut.pos <= pos).length;
}

export function pageCount(state: EditorState): number {
  return 1 + (paginationKey.getState(state)?.breaks.length ?? 0);
}

/** How many measuring passes may follow one another without a document change. */
const MAX_PASSES = 3;

/**
 * The pagination plugin. `onPages` hears the page count and the page with
 * the cursor whenever either may have changed.
 */
export function pagination(onPages: (count: number, current: number) => void): Plugin {
  return new Plugin<PaginationState>({
    key: paginationKey,
    state: {
      init: () => ({ breaks: [], decorations: DecorationSet.empty, layouts: 0 }),
      apply(tr, value, _old, state) {
        const layouts = value.layouts + (tr.getMeta(RELAYOUT) ? 1 : 0);
        const next = tr.getMeta(paginationKey) as PlacedBreak[] | undefined;
        if (next) return { breaks: next, decorations: decorate(state.doc, next), layouts };
        if (!tr.docChanged) return layouts === value.layouts ? value : { ...value, layouts };
        return {
          breaks: value.breaks.map((cut) => ({
            ...cut,
            pos: tr.mapping.map(cut.pos, cut.kind === 'line' ? -1 : 1),
          })),
          decorations: value.decorations.map(tr.mapping, tr.doc),
          layouts,
        };
      },
    },
    props: {
      decorations: (state) => paginationKey.getState(state)?.decorations,
    },
    view(view) {
      let frame = 0;
      let passes = 0;
      const report = (state: EditorState) => onPages(pageCount(state), pageAt(state));
      const run = () => {
        frame = 0;
        if (!view.dom.isConnected) return;
        const next = layoutBreaks(view);
        const current = paginationKey.getState(view.state)?.breaks ?? [];
        if (sameBreaks(current, next) || passes >= MAX_PASSES) return;
        passes += 1;
        view.dispatch(view.state.tr.setMeta(paginationKey, next).setMeta('addToHistory', false));
      };
      // Measured before the next paint, so a break never shows out of place.
      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(run);
      };
      const onFonts = () => {
        passes = 0;
        schedule();
      };
      document.fonts.addEventListener('loadingdone', onFonts);
      view.dom.addEventListener('load', onFonts, true);
      schedule();
      report(view.state);
      return {
        update(next, previous) {
          const relaid =
            paginationKey.getState(next.state)?.layouts !==
            paginationKey.getState(previous)?.layouts;
          if (next.state.doc !== previous.doc || relaid) {
            passes = 0;
            schedule();
          } else if (paginationKey.getState(next.state) !== paginationKey.getState(previous)) {
            schedule();
          }
          report(next.state);
        },
        destroy() {
          cancelAnimationFrame(frame);
          document.fonts.removeEventListener('loadingdone', onFonts);
          view.dom.removeEventListener('load', onFonts, true);
        },
      };
    },
  });
}
