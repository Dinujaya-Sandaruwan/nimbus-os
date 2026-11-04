import { syntaxTree } from '@codemirror/language';
import { StateField, type EditorState, type Range, type Text } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';

import { parseNote, type Block } from '../../shared/markdown/blocks';

import { DrawnWidget } from './drawnWidget';
import { editorEnv, refreshPreview } from './env';
import { footnoteNumbersOf } from './footnotes';
import { inlinesToDom } from './inlineDom';
import { isRevealed, revealedLines } from './reveal';
import { frontmatterOf } from './syntax';

type TableBlock = Extract<Block, { type: 'table' }>;

const ROW_HEIGHT = 34;
const CALLOUT = /^ {0,3}> ?\[![^\]\s]+\]/;
const HIDDEN = Decoration.replace({ block: true });
const MERMAID = /^ {0,3}(?:`{3,}|~{3,})\s*mermaid\s*$/i;
const DRAWN_BLOCKS = new Set(['HTMLBlock', 'MathBlock', 'FencedCode']);
const DRAWN_TYPES = new Set<Block['type']>(['callout', 'html', 'math', 'code']);

/** A table drawn as a table. Clicking anywhere but a link puts the caret in, which unpacks it. */
class TableWidget extends WidgetType {
  constructor(
    readonly source: string,
    readonly table: TableBlock,
  ) {
    super();
  }
  override eq(other: TableWidget) {
    return other.source === this.source;
  }
  toDOM(view: EditorView) {
    const env = view.state.facet(editorEnv).current;
    const wrap = document.createElement('div');
    wrap.className = 'cm-vTableWrap';
    const table = document.createElement('table');
    table.className = 'cm-vTable';
    const cell = (kind: 'td' | 'th', nodes: Parameters<typeof inlinesToDom>[0], at: number) => {
      const element = document.createElement(kind);
      const align = this.table.align[at];
      if (align) element.style.textAlign = align;
      element.append(...inlinesToDom(nodes, env));
      return element;
    };
    const head = table.createTHead().insertRow();
    this.table.head.forEach((nodes, at) => head.append(cell('th', nodes, at)));
    const body = table.createTBody();
    for (const row of this.table.rows) {
      const line = body.insertRow();
      row.forEach((nodes, at) => line.append(cell('td', nodes, at)));
    }
    wrap.append(table);
    return wrap;
  }
  override get estimatedHeight() {
    return (this.table.rows.length + 1) * ROW_HEIGHT;
  }
  override ignoreEvent() {
    return false;
  }
}

/**
 * Where a comment that takes whole lines ends, as the reader reads one: from a line that
 * starts with %% to the next line with %% in it, whatever's between, or the note's end.
 */
function commentEnd(doc: Text, from: number): number | null {
  const first = doc.lineAt(from);
  if (first.from !== from || !first.text.startsWith('%%')) return null;
  if (first.text.slice(2).includes('%%')) {
    return /^%%(?:(?!%%).)*%%\s*$/.test(first.text) ? first.to : null;
  }
  for (let at = first.number + 1; at <= doc.lines; at++) {
    const line = doc.line(at);
    if (line.text.includes('%%')) return line.to;
  }
  return doc.length;
}

/**
 * Tables, callouts, raw HTML, math, diagrams, comments and frontmatter replace whole lines, which only a
 * state field may do. Top-level nodes only, so this stays cheap on a long note. Exported
 * for tests.
 */
export function buildBlockDecorations(state: EditorState): DecorationSet {
  const { doc } = state;
  const out: Range<Decoration>[] = [];
  const env = state.facet(editorEnv).current;
  const listed = env?.listed ?? false;
  const footnoteKey = () => [...footnoteNumbersOf(doc).keys()].join();

  const drawn = (kind: DrawnWidget['kind'], source: string, from: number, to: number) => {
    const widget = new DrawnWidget(
      kind,
      source,
      listed,
      source.includes('[^') ? footnoteKey() : '',
    );
    out.push(Decoration.replace({ widget, block: true }).range(from, to));
  };

  const front = frontmatterOf(doc);
  if (env?.draw && front && front.properties.length > 0 && !isRevealed(state, 0, front.to)) {
    drawn('properties', doc.sliceString(0, front.to), 0, front.to);
  }

  let skipTo = 0;
  const cursor = syntaxTree(state).cursor();
  if (cursor.firstChild()) {
    do {
      if (front && cursor.from <= front.to) continue;
      if (cursor.from < skipTo) continue;
      const { name, from, to } = cursor;
      if (doc.lineAt(from).from !== from) continue;

      if (name === 'Paragraph' || name === 'CommentBlock') {
        const end = name === 'CommentBlock' ? doc.lineAt(to).to : commentEnd(doc, from);
        if (end !== null) {
          skipTo = end;
          if (!isRevealed(state, from, end)) out.push(HIDDEN.range(from, end));
        }
        continue;
      }

      if (doc.lineAt(to).to !== to || isRevealed(state, from, to)) continue;
      if (name === 'Table') {
        const source = doc.sliceString(from, to);
        const block = parseNote(source).blocks[0];
        if (block?.type !== 'table') continue;
        out.push(
          Decoration.replace({ widget: new TableWidget(source, block), block: true }).range(
            from,
            to,
          ),
        );
      } else if (env?.draw && (name === 'Blockquote' || DRAWN_BLOCKS.has(name))) {
        const firstLine = doc.lineAt(from).text;
        if (name === 'Blockquote' && !CALLOUT.test(firstLine)) continue;
        if (name === 'FencedCode' && !MERMAID.test(firstLine)) continue;
        const source = doc.sliceString(from, to);
        const { blocks } = parseNote(source);
        const type = blocks[0]?.type;
        if (blocks.length !== 1 || !type || !DRAWN_TYPES.has(type)) continue;
        drawn('blocks', source, from, to);
      }
    } while (cursor.nextSibling());
  }
  return Decoration.set(out, true);
}

export const blockWidgets = StateField.define<DecorationSet>({
  create: buildBlockDecorations,
  update(value, tr) {
    if (
      tr.docChanged ||
      syntaxTree(tr.startState) !== syntaxTree(tr.state) ||
      revealedLines(tr.startState) !== revealedLines(tr.state) ||
      tr.effects.some((effect) => effect.is(refreshPreview))
    ) {
      return buildBlockDecorations(tr.state);
    }
    return value;
  },
  provide: (field) => EditorView.decorations.from(field),
});
