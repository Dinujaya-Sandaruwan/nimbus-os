import { syntaxTree } from '@codemirror/language';
import { StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';

import { parseNote, type Block } from '../../shared/markdown/blocks';
import type { Frontmatter } from '../../shared/markdown/frontmatter';
import { parseInline } from '../../shared/markdown/inline';

import { editorEnv, refreshPreview } from './env';
import { inlinesToDom } from './inlineDom';
import { isRevealed, revealedLines } from './reveal';
import { frontmatterOf } from './syntax';

type TableBlock = Extract<Block, { type: 'table' }>;

const ROW_HEIGHT = 34;
const PROPERTY_HEIGHT = 28;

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

/** A note's YAML, tucked into a quiet list like Obsidian's properties. */
class PropertiesWidget extends WidgetType {
  constructor(
    readonly source: string,
    readonly properties: Frontmatter['properties'],
  ) {
    super();
  }
  override eq(other: PropertiesWidget) {
    return other.source === this.source;
  }
  toDOM(view: EditorView) {
    const env = view.state.facet(editorEnv).current;
    const list = document.createElement('dl');
    list.className = 'cm-vProperties';
    for (const { key, value } of this.properties) {
      const name = document.createElement('dt');
      name.textContent = key;
      const held = document.createElement('dd');
      const isTags = /^tags?$/i.test(key);
      if (value === null || value.length === 0) {
        held.textContent = 'Empty';
        held.className = 'cm-vPropertyEmpty';
      } else if (typeof value === 'string' && !isTags) {
        held.append(...inlinesToDom(parseInline(value), env));
      } else {
        for (const item of typeof value === 'string' ? [value] : value) {
          const chip = document.createElement('span');
          chip.className = isTags ? 'cm-vTag' : 'cm-vChip';
          if (isTags) {
            const tag = item.replace(/^#/, '');
            chip.textContent = `#${tag}`;
            chip.dataset.tag = tag;
          } else {
            chip.append(...inlinesToDom(parseInline(item), env));
          }
          held.append(chip);
        }
      }
      list.append(name, held);
    }
    return list;
  }
  override get estimatedHeight() {
    return this.properties.length * PROPERTY_HEIGHT + 24;
  }
  override ignoreEvent() {
    return false;
  }
}

/**
 * Tables and frontmatter replace whole lines, which only a state field may do.
 * Top-level nodes only, so this stays cheap on a long note. Exported for tests.
 */
export function buildBlockDecorations(state: EditorState): DecorationSet {
  const { doc } = state;
  const out: Range<Decoration>[] = [];

  const front = frontmatterOf(doc);
  if (front && front.properties.length > 0 && !isRevealed(state, 0, front.to)) {
    out.push(
      Decoration.replace({
        widget: new PropertiesWidget(doc.sliceString(0, front.to), front.properties),
        block: true,
      }).range(0, front.to),
    );
  }

  const cursor = syntaxTree(state).cursor();
  if (cursor.firstChild()) {
    do {
      if (cursor.name !== 'Table' || (front && cursor.from <= front.to)) continue;
      const { from, to } = cursor;
      if (doc.lineAt(from).from !== from || doc.lineAt(to).to !== to) continue;
      if (isRevealed(state, from, to)) continue;
      const source = doc.sliceString(from, to);
      const block = parseNote(source).blocks[0];
      if (block?.type !== 'table') continue;
      out.push(
        Decoration.replace({ widget: new TableWidget(source, block), block: true }).range(from, to),
      );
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
