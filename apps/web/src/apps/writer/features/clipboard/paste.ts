import {
  Fragment,
  Slice,
  type Mark,
  type Node as PMNode,
  type ResolvedPos,
} from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

import { FORMAT_MARKS } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';

/**
 * How pasted content takes on formatting, as Word's Paste Options: Keep
 * Source Formatting, Merge Formatting (only emphasis survives, the rest
 * comes from where it lands) and Keep Text Only.
 */
export type PasteMode = 'keep' | 'merge' | 'text';

/** The emphasis Merge Formatting keeps from the source. */
const EMPHASIS = [schema.marks.bold, schema.marks.italic, schema.marks.underline];

/** A pasted paragraph takes the formatting of the one it lands in. */
function paragraphLike($context: ResolvedPos, content: readonly PMNode[]): PMNode {
  const parent = $context.parent;
  const attrs =
    parent.type === schema.nodes.paragraph
      ? { style: parent.attrs.style as unknown, props: parent.attrs.props as unknown }
      : null;
  return schema.nodes.paragraph.create(attrs, content);
}

/**
 * Plain text as Word pastes it: a paragraph a line, tabs as tabs, all in
 * the formatting at the cursor.
 */
export function textSlice(
  text: string,
  $context: ResolvedPos,
  marks: readonly Mark[] = $context.marks(),
): Slice {
  const paragraphs = text.split(/\r\n?|\n/).map((line) =>
    paragraphLike(
      $context,
      line
        .split('\t')
        .flatMap((part, index) => [
          ...(index ? [schema.nodes.tab.create(null, null, marks)] : []),
          ...(part ? [schema.text(part, marks)] : []),
        ]),
    ),
  );
  return Slice.maxOpen(Fragment.from(paragraphs));
}

/** Formatting marks give way to those at the cursor; emphasis and links stay. */
function mergeMarks(marks: readonly Mark[], destination: readonly Mark[]): readonly Mark[] {
  let out: readonly Mark[] = destination.filter((mark) => FORMAT_MARKS.includes(mark.type));
  for (const mark of marks)
    if (!FORMAT_MARKS.includes(mark.type) || EMPHASIS.includes(mark.type)) out = mark.addToSet(out);
  return out;
}

/** Merge Formatting: the slice restyled to match where it lands. */
export function mergeSlice(slice: Slice, $context: ResolvedPos): Slice {
  const destination = $context.marks();
  const map = (fragment: Fragment): Fragment => {
    const nodes: PMNode[] = [];
    fragment.forEach((node) => {
      if (node.isInline) nodes.push(node.mark(mergeMarks(node.marks, destination)));
      else if (node.type === schema.nodes.paragraph) {
        const like = paragraphLike($context, []);
        nodes.push(node.type.create({ ...node.attrs, ...like.attrs }, map(node.content)));
      } else nodes.push(node.copy(map(node.content)));
    });
    return Fragment.from(nodes);
  };
  return new Slice(map(slice.content), slice.openStart, slice.openEnd);
}

/** Set just before a paste from the ribbon, for the plugin to act on. */
const pending = new WeakMap<EditorView, PasteMode>();

/** Pastes plain text Word's way, and restyles pastes asked to merge. */
export function pastePlugin(): Plugin {
  return new Plugin({
    props: {
      // Formatting turned on at the cursor (Ctrl+B, then paste) counts too.
      clipboardTextParser: (text, $context, _plain, view) =>
        textSlice(text, $context, view.state.storedMarks ?? $context.marks()),
      transformPasted: (slice, view) =>
        pending.get(view) === 'merge' ? mergeSlice(slice, view.state.selection.$from) : slice,
    },
  });
}

/** What the system clipboard holds, or null when the browser won't say. */
async function readClipboard(): Promise<{ html: string | null; text: string } | null> {
  try {
    let html: string | null = null;
    let text = '';
    for (const item of await navigator.clipboard.read()) {
      if (html === null && item.types.includes('text/html'))
        html = await (await item.getType('text/html')).text();
      if (!text && item.types.includes('text/plain'))
        text = await (await item.getType('text/plain')).text();
    }
    return { html, text };
  } catch {
    // Some browsers read only text; some pages have no clipboard at all.
    try {
      return { html: null, text: await navigator.clipboard.readText() };
    } catch {
      return null;
    }
  }
}

/**
 * The ribbon's Paste: reads the clipboard and pastes it through the
 * editor's own paste handling, in the mode asked. False when the browser
 * keeps the clipboard from the page, and only Ctrl+V can paste.
 */
export async function pasteClipboard(view: EditorView, mode: PasteMode): Promise<boolean> {
  const content = await readClipboard();
  if (!content) return false;
  view.focus();
  if (mode === 'text' || content.html === null) {
    view.pasteText(content.text);
    return true;
  }
  pending.set(view, mode);
  try {
    view.pasteHTML(content.html);
  } finally {
    pending.delete(view);
  }
  return true;
}
