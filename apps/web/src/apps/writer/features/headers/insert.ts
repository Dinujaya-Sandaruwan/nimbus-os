import { Fragment, type Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs, type DocAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { Align, HeaderKind, HeaderSet, PageNumberFormat } from '../../shared/model/types';

import { kindOf, storyContent, type Part } from './stories';

/** A header or footer from Word's gallery, as the blocks it's made of. */
export type Design = 'blank' | 'threeColumns';

const styleOf = (part: Part) => (part === 'headers' ? 'Header' : 'Footer');

function field(type: 'PAGE' | 'NUMPAGES', result: string): PMNode {
  return schema.nodes.field.create({ type, instr: type, result });
}

function line(part: Part, content: PMNode[], align?: Align): PMNode {
  return schema.nodes.paragraph.create(
    { style: styleOf(part), props: align ? { align } : {} },
    content,
  );
}

/** The blocks of a gallery design: a blank line, or three placeholders on the style's tabs. */
export function designContent(part: Part, design: Design): Fragment {
  if (design === 'blank') return Fragment.from(line(part, [schema.text('[Type here]')]));
  const placeholder = schema.text('[Type here]');
  const tab = schema.nodes.tab.create();
  return Fragment.from(line(part, [placeholder, tab, placeholder, tab, placeholder]));
}

/** Word's page-number designs: a plain number left, centred or right, or "Page X of Y". */
export type NumberDesign = 'left' | 'center' | 'right' | 'pageOfPages';

export function numberContent(part: Part, design: NumberDesign): Fragment {
  if (design === 'pageOfPages')
    return Fragment.from(
      line(
        part,
        [schema.text('Page '), field('PAGE', '1'), schema.text(' of '), field('NUMPAGES', '1')],
        'center',
      ),
    );
  return Fragment.from(line(part, [field('PAGE', '1')], design));
}

/** The kind of header the page the cursor is on shows. */
export function currentKind(state: EditorState, page: number): HeaderKind {
  return kindOf(page, docAttrs(state.doc).page);
}

function setPart(attrs: DocAttrs, part: Part, kind: HeaderKind, content: Fragment): HeaderSet {
  const json: unknown = content.toJSON();
  return { ...attrs[part], [kind]: json };
}

/** Puts a design in the header or footer of this kind, in place of what was there. */
export function setStory(part: Part, kind: HeaderKind, content: Fragment): Command {
  return (state, dispatch) => {
    dispatch?.(state.tr.setDocAttribute(part, setPart(docAttrs(state.doc), part, kind, content)));
    return true;
  };
}

/** Takes away every header, or every footer, as Word's Remove Header does. */
export function removeStories(part: Part): Command {
  return (state, dispatch) => {
    if (!Object.keys(docAttrs(state.doc)[part]).length) return false;
    dispatch?.(state.tr.setDocAttribute(part, {}));
    return true;
  };
}

/** Whether a story's blocks hold a PAGE field. */
function hasPageNumber(content: Fragment): boolean {
  let found = false;
  content.descendants((node) => {
    if (node.type === schema.nodes.field && node.attrs.type === 'PAGE') found = true;
    return !found;
  });
  return found;
}

/** Drops paragraphs holding a PAGE field, leaving a story empty if that was all. */
function withoutPageNumbers(content: Fragment): Fragment | null {
  const kept: PMNode[] = [];
  content.forEach((block) => {
    if (!hasPageNumber(Fragment.from(block))) kept.push(block);
  });
  return kept.length ? Fragment.from(kept) : null;
}

/** Word's Remove Page Numbers: every page number in every header and footer goes. */
export function removePageNumbers(): Command {
  return (state, dispatch) => {
    const attrs = docAttrs(state.doc);
    let tr = state.tr;
    let changed = false;
    for (const part of ['headers', 'footers'] as const) {
      const set: HeaderSet = {};
      for (const kind of ['default', 'first', 'even'] as const) {
        const content = storyContent(attrs, part, kind);
        if (content && hasPageNumber(content)) {
          changed = true;
          const rest = withoutPageNumbers(content);
          if (rest) set[kind] = rest.toJSON();
        } else if (kind in attrs[part]) set[kind] = attrs[part][kind];
      }
      tr = tr.setDocAttribute(part, set);
    }
    if (!changed) return false;
    dispatch?.(tr);
    return true;
  };
}

/** Word's Format Page Numbers: the number style, and where counting starts. */
export function formatPageNumbers(format: PageNumberFormat, start?: number): Command {
  return (state, dispatch) => {
    const page = docAttrs(state.doc).page;
    const pageNumbers = start === undefined ? { format } : { format, start };
    dispatch?.(state.tr.setDocAttribute('page', { ...page, pageNumbers }));
    return true;
  };
}
