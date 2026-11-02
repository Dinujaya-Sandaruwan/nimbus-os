import { DOMSerializer, Fragment, type Node as PMNode } from 'prosemirror-model';
import { Plugin, type EditorState, type PluginKey } from 'prosemirror-state';
import { TableMap } from 'prosemirror-tables';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';

import { RELAYOUT } from '../../shared/editor/layout';
import { pageAt, pageCount, pagesKey, type PageStart } from '../../shared/editor/pages';
import { docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { PageSetup } from '../../shared/model/types';

import { GAP_CLASS, measureBlocks, ROW_GAP_CLASS, whileMeasuring } from './measure';
import { paginate, type FlowBlock, type PageGeometry } from './paginate';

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

/**
 * How the pages make room for notes: footnotes at the foot of the page
 * that refers to them, endnotes after the text on the last page.
 */
export interface NoteLayout {
  /** How tall a note prints, in CSS pixels at 100%. */
  height: (view: EditorView, note: PMNode) => number;
  /** Room above a page's footnotes, and above the endnotes, for their separator. */
  separator: number;
}

export interface PlacedBreak extends PageStart {
  /** How far the break pushes what follows it down. */
  shift: number;
  /** For `block`: the top margin that puts it at the top of its page. */
  margin: number;
  /** For `row`: the header rows drawn again above it. */
  repeat?: RepeatedRows;
}

/** A table's header rows as they stand again at the top of a later page. */
interface RepeatedRows {
  rows: number;
  height: number;
  columns: number[];
}

/** Where the pages break, and how far down the last one the text ends. */
export interface PageLayout {
  breaks: PlacedBreak[];
  /** In CSS pixels at 100% from the top of the last page's text. */
  end: number;
}

interface PaginationState extends PageLayout {
  decorations: DecorationSet;
  /** Counts `RELAYOUT` transactions, so the view knows to measure again. */
  layouts: number;
}

/** The shared key, typed with everything the plugin keeps. */
const paginationKey = pagesKey as PluginKey<PaginationState>;

const round = (value: number) => Math.round(value * 100) / 100;

function gapElement(height: number): HTMLElement {
  const el = document.createElement('span');
  el.className = GAP_CLASS;
  el.contentEditable = 'false';
  el.style.height = `${height}px`;
  return el;
}

/**
 * The table row that carries a page break through a table: as tall as the
 * way to the next page, then the table's header rows again. Those are a
 * table of their own, as a row can only hold cells; it never takes a click.
 */
function rowGapElement(doc: PMNode, cut: PlacedBreak): HTMLElement {
  const row = document.createElement('tr');
  row.className = ROW_GAP_CLASS;
  row.contentEditable = 'false';
  const $row = doc.resolve(cut.pos);
  const table = $row.parent;
  const cell = row.appendChild(document.createElement('td'));
  cell.colSpan = TableMap.get(table).width;
  const gap = cell.appendChild(document.createElement('div'));
  gap.style.height = `${cut.shift - (cut.repeat?.height ?? 0)}px`;
  if (cut.repeat) {
    const clone = DOMSerializer.fromSchema(schema).serializeNode(
      table.copy(Fragment.fromArray(range(cut.repeat.rows).map((at) => table.child(at)))),
    ) as HTMLElement;
    const columns = document.createElement('colgroup');
    for (const width of cut.repeat.columns) {
      columns.appendChild(document.createElement('col')).style.width = `${width}px`;
    }
    clone.prepend(columns);
    cell.appendChild(clone);
  }
  return row;
}

const range = (length: number) => Array.from({ length }, (_, at) => at);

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
      if (cut.kind === 'row')
        return Decoration.widget(cut.pos, () => rowGapElement(doc, cut), {
          side: -1,
          ignoreSelection: true,
          key: `row:${cut.shift}:${repeatKey(doc, cut)}`,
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

/** What a repeated header shows, so editing the real one draws it again. */
function repeatKey(doc: PMNode, cut: PlacedBreak): string {
  if (!cut.repeat) return '';
  const table = doc.resolve(cut.pos).parent;
  const rows = range(cut.repeat.rows).map((at) => table.child(at).toJSON() as unknown);
  return JSON.stringify([rows, cut.repeat.columns, table.attrs.style, table.attrs.look]);
}

const sameBreak = (a: PlacedBreak, b: PlacedBreak) =>
  a.pos === b.pos &&
  a.kind === b.kind &&
  a.repeat?.height === b.repeat?.height &&
  Math.abs(a.shift - b.shift) < 0.5 &&
  Math.abs(a.margin - b.margin) < 0.5;

const sameLayout = (a: PageLayout, b: PageLayout) =>
  Math.abs(a.end - b.end) < 0.5 &&
  a.breaks.length === b.breaks.length &&
  a.breaks.every((cut, i) => {
    const other = b.breaks[i];
    return other !== undefined && sameBreak(cut, other);
  });

/** How tall the document's endnotes print together, none when it has none. */
function endnotesHeight(doc: PMNode, height: (note: PMNode) => number): number {
  let total = 0;
  doc.descendants((node) => {
    if (node.type !== schema.nodes.footnote) return true;
    if (node.attrs.kind === 'end') total += height(node);
    return false;
  });
  return total;
}

/** Measures the view and works out where its pages break. */
export function layoutBreaks(view: EditorView, notes?: NoteLayout): PageLayout {
  const width = parseFloat(getComputedStyle(view.dom).width);
  const scale = view.dom.getBoundingClientRect().width / width;
  if (!(scale > 0)) return { breaks: [], end: 0 };
  const { doc } = view.state;
  const geometry = { ...pageGeometry(docAttrs(doc).page), noteSeparator: notes?.separator };
  const height = notes && ((note: PMNode) => notes.height(view, note));
  return whileMeasuring(view, () => {
    const blocks = measureBlocks(view, scale, height);
    const last = blocks.at(-1);
    // The endnotes follow the text as one more block, taking a page of their own if need be.
    const ends = height && last ? endnotesHeight(doc, height) : 0;
    const flow: FlowBlock[] =
      last && ends > 0
        ? [...blocks, { top: last.bottom, bottom: last.bottom + (notes?.separator ?? 0) + ends }]
        : blocks;
    const cuts = paginate(flow, geometry);
    const end = (last?.bottom ?? 0) - (cuts.at(-1)?.top ?? 0);
    const breaks = cuts.flatMap((cut): PlacedBreak[] => {
      if (cut.block === blocks.length)
        return [{ pos: doc.content.size, kind: 'block', shift: round(cut.shift), margin: 0 }];
      const block = blocks[cut.block];
      if (!block) return [];
      if (cut.line > 0 && block.kind === 'row')
        return [
          {
            pos: block.lineStart(cut.line),
            kind: 'row',
            shift: round(cut.shift),
            margin: 0,
            ...(block.repeat
              ? { repeat: { ...block.repeat, columns: block.columns ?? [] } }
              : {}),
          },
        ];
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
    return { breaks, end: round(end) };
  });
}

/** How many measuring passes may follow one another without a document change. */
const MAX_PASSES = 3;

/**
 * The pagination plugin. `onPages` hears the page count and the page with
 * the cursor whenever either may have changed; `notes`, when given, makes
 * room for footnotes and endnotes.
 */
export function pagination(
  onPages: (count: number, current: number) => void,
  notes?: NoteLayout,
): Plugin {
  return new Plugin<PaginationState>({
    key: paginationKey,
    state: {
      init: () => ({ breaks: [], end: 0, decorations: DecorationSet.empty, layouts: 0 }),
      apply(tr, value, _old, state) {
        const layouts = value.layouts + (tr.getMeta(RELAYOUT) ? 1 : 0);
        const next = tr.getMeta(paginationKey) as PageLayout | undefined;
        if (next) return { ...next, decorations: decorate(state.doc, next.breaks), layouts };
        if (!tr.docChanged) return layouts === value.layouts ? value : { ...value, layouts };
        return {
          end: value.end,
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
        const next = layoutBreaks(view, notes);
        const current = paginationKey.getState(view.state) ?? { breaks: [], end: 0 };
        if (sameLayout(current, next) || passes >= MAX_PASSES) return;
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
