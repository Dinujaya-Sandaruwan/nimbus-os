import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { numOf } from '../../shared/editor/lists';
import { inlineStyle, runDeclarations, type Declarations } from '../../shared/model/css';
import { docAttrs } from '../../shared/model/document';
import { ListCounter, listLevel } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';
import type { NumLevel, ParaProps, RunProps } from '../../shared/model/types';

import { symbolText } from './symbolFonts';
import './listMarkers.css';

export interface ListMarker {
  /** Where the paragraph starts. */
  pos: number;
  node: PMNode;
  text: string;
  level: NumLevel;
}

/** Every list paragraph's bullet or number, counted through the document in order. */
export function listMarkers(doc: PMNode): ListMarker[] {
  const { numbering } = docAttrs(doc);
  const out: ListMarker[] = [];
  if (!Object.keys(numbering.nums).length) return out;
  const counter = new ListCounter(numbering);
  doc.descendants((node, pos) => {
    if (node.type !== schema.nodes.paragraph) return true;
    const num = numOf(node);
    const text = counter.next(num);
    const level = num ? listLevel(numbering, num) : undefined;
    if (text !== null && level) out.push({ pos, node, text, level });
    return false;
  });
  return out;
}

/**
 * The list level's indents, where the paragraph sets none of its own:
 * the text at the level's indent, the first line hanging back for the
 * marker.
 */
export function listIndents(level: NumLevel, props: ParaProps): Declarations {
  const out: Declarations = {};
  if (props.indentLeft === undefined) out['margin-left'] = `${level.indent}pt`;
  if (props.indentFirst === undefined) out['text-indent'] = `${-level.hanging}pt`;
  return out;
}

/** A marker takes the paragraph mark's font, as Word's do, under the level's own. */
function markerRun(mark: RunProps | null, level: NumLevel): RunProps {
  const run: RunProps = {};
  if (mark?.font) run.font = mark.font;
  if (mark?.size !== undefined) run.size = mark.size;
  if (mark?.bold !== undefined) run.bold = mark.bold;
  if (mark?.italic !== undefined) run.italic = mark.italic;
  if (mark?.color) run.color = mark.color;
  return { ...run, ...level.run };
}

function markerDom(marker: ListMarker, style: string): HTMLElement {
  const { level, text } = marker;
  const span = document.createElement('span');
  span.className = 'w-list-marker';
  span.contentEditable = 'false';
  span.dataset.align = level.align;
  span.dataset.suffix = level.suffix;
  span.setAttribute('style', style);
  // After a tab, the text starts at the level's indent.
  if (level.suffix === 'tab') span.style.minWidth = `${level.hanging}pt`;
  const number = document.createElement('span');
  number.className = 'w-list-number';
  number.textContent = text;
  span.append(number);
  return span;
}

export function listDecorations(doc: PMNode): DecorationSet {
  const decorations: Decoration[] = [];
  for (const marker of listMarkers(doc)) {
    const { pos, node, level } = marker;
    const indents = inlineStyle(listIndents(level, node.attrs.props as ParaProps));
    if (indents) decorations.push(Decoration.node(pos, pos + node.nodeSize, { style: indents }));
    const run = markerRun(node.attrs.mark as RunProps | null, level);
    // A bullet from the Symbol or Wingdings font is drawn as Unicode, in the text's font.
    const { text, font } = symbolText(marker.text, run.font);
    const { font: _font, ...unfonted } = run;
    const style = inlineStyle(runDeclarations(font ? run : unfonted));
    decorations.push(
      Decoration.widget(pos + 1, () => markerDom({ ...marker, text }, style), {
        side: -1,
        ignoreSelection: true,
        key: ['list', text, level.align, level.suffix, level.hanging, style].join('|'),
      }),
    );
  }
  return DecorationSet.create(doc, decorations);
}

const listKey = new PluginKey<DecorationSet>('writerListMarkers');

/** Draws list paragraphs' bullets and numbers, and indents them by their level. */
export function listMarkersPlugin(): Plugin {
  return new Plugin<DecorationSet>({
    key: listKey,
    state: {
      init: (_, state) => listDecorations(state.doc),
      apply: (tr, set, _old, state) => (tr.docChanged ? listDecorations(state.doc) : set),
    },
    props: {
      decorations: (state) => listKey.getState(state),
    },
  });
}
