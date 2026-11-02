import type { Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';

import { countText } from '../../shared/editor/count';
import { pageAt, pageCount } from '../../shared/editor/pages';
import { docAttrs } from '../../shared/model/document';
import { formatNumber } from '../../shared/model/numbering';
import { schema, type FieldType } from '../../shared/model/schema';
import type { DocProperties, NumFormat } from '../../shared/model/types';

import { formatDate, isTimePicture } from './picture';

/**
 * What a field's code says: its name, what it names after that (the
 * property of `DOCPROPERTY Company`), its `\@` picture and its `\*` formats.
 */
export interface FieldCode {
  name: string;
  argument: string | null;
  picture: string | null;
  formats: string[];
}

export function parseCode(instr: string): FieldCode {
  const name = /^\s*([A-Za-z]+)/.exec(instr)?.[1]?.toUpperCase() ?? '';
  const picture = /\\@\s*(?:"([^"]*)"|(\S+))/.exec(instr);
  const formats = [...instr.matchAll(/\\\*\s*(\w+)/g)].map((match) => match[1] ?? '');
  const argument = /^\s*[A-Za-z]+\s+(?:"([^"]*)"|([^\\\s]\S*))/.exec(instr);
  return {
    name,
    argument: argument ? (argument[1] ?? argument[2] ?? null) : null,
    picture: picture ? (picture[1] ?? picture[2] ?? null) : null,
    formats,
  };
}

/** A field's code as Word writes it, with the picture quoted. */
export function fieldCode(name: string, picture?: string | null, format?: string | null): string {
  return [name, picture ? `\\@ "${picture}"` : '', format ? `\\* ${format}` : '']
    .filter(Boolean)
    .join(' ');
}

/** What a field is worked out from, besides the document. */
export interface FieldContext {
  now: Date;
  /** The document's file name, as FILENAME shows it. */
  fileName: string;
}

const DEFAULT_PICTURE: Partial<Record<string, string>> = {
  DATE: 'M/d/yyyy',
  TIME: 'h:mm AM/PM',
  CREATEDATE: 'M/d/yyyy h:mm:ss AM/PM',
  SAVEDATE: 'M/d/yyyy h:mm:ss AM/PM',
};

const NUMBER_FORMATS: Record<string, NumFormat> = {
  arabic: 'decimal',
  roman: 'lowerRoman',
  alphabetic: 'lowerLetter',
  ordinal: 'ordinal',
  cardtext: 'cardinalText',
  ordtext: 'ordinalText',
};

/** The `\*` formats that change a number or its case, in the order given. */
function applyFormats(text: string, formats: readonly string[]): string {
  let out = text;
  for (const format of formats) {
    const key = format.toLowerCase();
    const number = NUMBER_FORMATS[key];
    if (number && /^\d+$/.test(out)) {
      out = formatNumber(Number(out), number);
      // ROMAN and ALPHABETIC in capitals give capitals.
      if (format === format.toUpperCase() && format !== format.toLowerCase())
        out = out.toUpperCase();
    } else if (key === 'upper') out = out.toUpperCase();
    else if (key === 'lower') out = out.toLowerCase();
    else if (key === 'firstcap') out = out.charAt(0).toUpperCase() + out.slice(1);
    else if (key === 'caps') out = out.replace(/(^|\s)(\p{L})/gu, (all) => all.toUpperCase());
  }
  return out;
}

const date = (stamp: string | undefined) => (stamp ? new Date(stamp) : null);

/** DOCPROPERTY's names for the document properties Writer keeps. */
const DOC_PROPERTY: Record<string, keyof DocProperties> = {
  author: 'creator',
  category: 'category',
  comments: 'description',
  company: 'company',
  keywords: 'keywords',
  lastsavedby: 'lastModifiedBy',
  subject: 'subject',
  title: 'title',
};

function docProperty(properties: DocProperties, name: string | null): string {
  const key = DOC_PROPERTY[(name ?? '').toLowerCase()];
  return key ? String(properties[key] ?? '') : 'Error! Unknown document property name.';
}

/** A caption's number: how many SEQ fields of its label come up to and including `pos`. */
function sequenceNumber(doc: PMNode, pos: number, label: string | null): number {
  let count = 0;
  doc.nodesBetween(0, pos + 1, (node) => {
    if (node.type !== schema.nodes.field) return true;
    const code = parseCode(String(node.attrs.instr));
    if (code.name === 'SEQ' && code.argument === label) count += 1;
    return false;
  });
  return count;
}

/**
 * The text a field shows, worked out afresh; null for fields Writer
 * doesn't compute, which keep the result they were saved with.
 */
export function fieldResult(
  state: EditorState,
  field: PMNode,
  pos: number,
  context: FieldContext,
): string | null {
  const code = parseCode(String(field.attrs.instr) || String(field.attrs.type));
  const { properties, settings } = docAttrs(state.doc);
  const picture = code.picture ?? DEFAULT_PICTURE[code.name];
  const when = (value: Date | null) =>
    value && !Number.isNaN(value.getTime()) && picture
      ? formatDate(value, picture, settings.lang)
      : '';
  const value = (() => {
    switch (code.name) {
      case 'DATE':
      case 'TIME':
        return when(context.now);
      case 'CREATEDATE':
        return when(date(properties.created));
      case 'SAVEDATE':
        return when(date(properties.modified));
      case 'AUTHOR':
        return properties.creator ?? '';
      case 'LASTSAVEDBY':
        return properties.lastModifiedBy ?? '';
      case 'TITLE':
        return properties.title ?? '';
      case 'SUBJECT':
        return properties.subject ?? '';
      case 'KEYWORDS':
        return properties.keywords ?? '';
      case 'COMMENTS':
        return properties.description ?? '';
      case 'DOCPROPERTY':
        return docProperty(properties, code.argument);
      case 'FILENAME':
        return context.fileName;
      case 'SEQ':
        return String(sequenceNumber(state.doc, pos, code.argument));
      case 'PAGE':
        return String(pageAt(state, pos));
      case 'NUMPAGES':
        return String(pageCount(state));
      case 'NUMWORDS':
        return String(countText(state.doc).words);
      case 'NUMCHARS':
        return String(countText(state.doc).characters);
      default:
        return null;
    }
  })();
  return value === null ? null : applyFormats(value, code.formats);
}

/** The field type attribute for a field name, OTHER for those Writer doesn't know. */
export function fieldType(name: string): FieldType {
  const known: readonly FieldType[] = [
    'PAGE',
    'NUMPAGES',
    'SECTIONPAGES',
    'DATE',
    'TIME',
    'CREATEDATE',
    'SAVEDATE',
    'AUTHOR',
    'TITLE',
    'SUBJECT',
    'KEYWORDS',
    'COMMENTS',
    'DOCPROPERTY',
    'LASTSAVEDBY',
    'FILENAME',
    'NUMWORDS',
    'NUMCHARS',
  ];
  return known.find((type) => type === name) ?? 'OTHER';
}

/**
 * A new field worked out at the cursor, in the formatting there; one that
 * comes out empty shows `placeholder` until it is next updated.
 */
export function newField(
  state: EditorState,
  instr: string,
  context: FieldContext,
  placeholder = '',
): PMNode {
  const { name } = parseCode(instr);
  const draft = schema.nodes.field.create({ type: fieldType(name), instr, result: '' });
  const worked = fieldResult(state, draft, state.selection.from, context);
  const result = worked?.length ? worked : placeholder;
  const marks = state.storedMarks ?? state.selection.$from.marks();
  return schema.nodes.field.create({ type: fieldType(name), instr, result }, null, marks);
}

/** Puts a field over the selection, the cursor after it. */
export function insertField(instr: string, context: FieldContext, placeholder?: string): Command {
  return (state, dispatch) => {
    if (!state.selection.$from.parent.inlineContent) return false;
    if (dispatch) {
      const node = newField(state, instr, context, placeholder);
      const tr = state.tr.replaceSelectionWith(node, false);
      dispatch(tr.setStoredMarks(node.marks).scrollIntoView());
    }
    return true;
  };
}

/**
 * Insert ▸ Date & Time: now in `picture`, as a DATE or TIME field when it
 * updates automatically, or else as text in the formatting at the cursor.
 */
export function insertDateTime(
  picture: string,
  automatic: boolean,
  context: FieldContext,
): Command {
  if (automatic)
    return insertField(fieldCode(isTimePicture(picture) ? 'TIME' : 'DATE', picture), context);
  return (state, dispatch) => {
    if (!state.selection.$from.parent.inlineContent) return false;
    const text = formatDate(context.now, picture, docAttrs(state.doc).settings.lang);
    dispatch?.(state.tr.insertText(text).scrollIntoView());
    return true;
  };
}

/** Fields in the selection, or the one beside the cursor. */
function selectedFields(state: EditorState): { node: PMNode; pos: number }[] {
  const found: { node: PMNode; pos: number }[] = [];
  const { selection } = state;
  if (selection.empty) {
    const { $from } = selection;
    const after = $from.nodeAfter;
    const before = $from.nodeBefore;
    if (after?.type === schema.nodes.field) found.push({ node: after, pos: $from.pos });
    else if (before?.type === schema.nodes.field)
      found.push({ node: before, pos: $from.pos - before.nodeSize });
    return found;
  }
  for (const { $from, $to } of selection.ranges)
    state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
      if (node.type === schema.nodes.field) found.push({ node, pos });
    });
  return found;
}

/** F9: works out the selected fields afresh, as one step to undo. */
export function updateFields(context: FieldContext): Command {
  return (state, dispatch) => {
    const fields = selectedFields(state);
    if (!fields.length) return false;
    const tr = state.tr;
    for (const { node, pos } of fields) {
      const result = fieldResult(state, node, pos, context);
      if (result !== null && result !== node.attrs.result)
        tr.setNodeAttribute(pos, 'result', result);
    }
    dispatch?.(tr);
    return true;
  };
}

/** Ctrl+Shift+F9: the selected fields become the text they show. */
export const unlinkFields: Command = (state, dispatch) => {
  const fields = selectedFields(state);
  if (!fields.length) return false;
  if (dispatch) {
    const tr = state.tr;
    for (const { node, pos } of [...fields].reverse()) {
      const text = String(node.attrs.result);
      if (text) tr.replaceWith(pos, pos + node.nodeSize, schema.text(text, node.marks));
      else tr.delete(pos, pos + node.nodeSize);
    }
    dispatch(tr);
  }
  return true;
};
