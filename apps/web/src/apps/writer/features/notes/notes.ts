import { Fragment, type Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command, type EditorState } from 'prosemirror-state';

import { openingStory } from '../../shared/editor/store';
import type { StorySource } from '../../shared/editor/story';
import { docAttrs, paragraph } from '../../shared/model/document';
import { formatNumber } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';

/** Footnotes print at the foot of their page, endnotes after the text. */
export type NoteKind = 'foot' | 'end';

export interface Note {
  pos: number;
  node: PMNode;
  kind: NoteKind;
  /** The mark it's referred to by: its number, or the custom mark it was given. */
  mark: string;
}

const kindOf = (node: PMNode): NoteKind => (node.attrs.kind === 'end' ? 'end' : 'foot');

/**
 * The document's notes in order. Footnotes count 1, 2, 3 and endnotes i,
 * ii, iii, each on their own, as Word numbers them; one given a custom
 * mark takes no number.
 */
export function notesIn(doc: PMNode): Note[] {
  const notes: Note[] = [];
  const count = { foot: 0, end: 0 };
  doc.descendants((node, pos) => {
    if (node.type !== schema.nodes.footnote) return true;
    const kind = kindOf(node);
    const custom = node.attrs.custom as string | null;
    const mark = custom ?? formatNumber(++count[kind], kind === 'foot' ? 'decimal' : 'lowerRoman');
    notes.push({ pos, node, kind, mark });
    return false;
  });
  return notes;
}

/** A note being typed in, as the store names it: "note:42". */
export function noteStoryName(pos: number): string {
  return `note:${String(pos)}`;
}

export function parseNoteStoryName(name: string | null): number | null {
  const match = name ? /^note:(\d+)$/.exec(name) : null;
  return match ? Number(match[1]) : null;
}

/** The style a new note's text is in. */
const textStyle = (kind: NoteKind) => (kind === 'foot' ? 'FootnoteText' : 'EndnoteText');

/** A note's paragraphs, or one empty in the note text style when it has none. */
export function noteContent(node: PMNode): Fragment {
  const json = node.attrs.content as unknown;
  try {
    const content = Array.isArray(json) ? Fragment.fromJSON(schema, json) : Fragment.empty;
    if (content.childCount) return content;
  } catch {
    // Content that no longer fits the schema starts over empty.
  }
  return Fragment.from(paragraph('', textStyle(kindOf(node))));
}

/**
 * Puts in a footnote or endnote reference after the selection, as Word
 * does, and opens the note to type its text.
 */
export function insertNote(kind: NoteKind): Command {
  return (state, dispatch) => {
    const { $to } = state.selection;
    if (!$to.parent.inlineContent) return false;
    if (!$to.parent.type.contentMatch.matchType(schema.nodes.footnote)) return false;
    if (dispatch) {
      const note = schema.nodes.footnote.create({
        kind,
        content: [paragraph('', textStyle(kind)).toJSON()],
      });
      const pos = $to.pos;
      const tr = state.tr.insert(pos, note);
      tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView();
      dispatch(openingStory(tr, noteStoryName(pos)));
    }
    return true;
  };
}

/** A note typed in apart from the body: its paragraphs kept in its reference's attributes. */
export function noteSource(pos: number): StorySource<unknown> {
  const at = (body: PMNode) => {
    const node = body.nodeAt(pos);
    return node?.type === schema.nodes.footnote ? node : null;
  };
  return {
    doc: (body) => {
      const node = at(body);
      const content = node ? noteContent(node) : Fragment.from(paragraph('', 'FootnoteText'));
      return schema.nodes.doc.create(
        { ...docAttrs(body), headers: {}, footers: {}, comments: {} },
        content,
      );
    },
    own: (body) => at(body)?.attrs.content as unknown,
    kept: (body) => at(body)?.attrs.content as unknown,
    merge: (_kept, story) => story.content.toJSON() as unknown,
    put: (tr, kept) => {
      const node = at(tr.doc);
      return node ? tr.setNodeMarkup(pos, undefined, { ...node.attrs, content: kept }) : tr;
    },
  };
}

/** The note after, or before, the selection's head, of a kind. */
export function nextNote(state: EditorState, kind: NoteKind, back = false): Note | null {
  const head = state.selection.head;
  const notes = notesIn(state.doc).filter((note) => note.kind === kind);
  return (
    (back
      ? notes.filter((note) => note.pos + 1 < head).at(-1)
      : notes.find((note) => note.pos >= head)) ?? null
  );
}

/** The note whose reference is nearest the selection's head, of either kind. */
export function nearestNote(state: EditorState): Note | null {
  const head = state.selection.head;
  const distance = (note: Note) => Math.abs(note.pos - head);
  return notesIn(state.doc).reduce<Note | null>(
    (best, note) => (!best || distance(note) < distance(best) ? note : best),
    null,
  );
}

/** Goes to the note after, or before, the selection's head, selecting its reference. */
export function goToNote(kind: NoteKind, back = false): Command {
  return (state, dispatch) => {
    const note = nextNote(state, kind, back);
    if (!note) return false;
    dispatch?.(
      state.tr.setSelection(TextSelection.create(state.doc, note.pos + 1)).scrollIntoView(),
    );
    return true;
  };
}
