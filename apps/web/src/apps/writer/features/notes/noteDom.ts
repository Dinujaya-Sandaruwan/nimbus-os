import { DOMSerializer, type Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';

import { docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { Styles } from '../../shared/model/types';

import styles from './Notes.module.css';
import { noteContent } from './notes';

/** Room above a page's footnotes, and above the endnotes, for the separator line. */
export const NOTE_SEPARATOR = 16;

/** The CSS property a note's text reads its mark from, to show it first. */
export const markStyle = (mark: string) => ({ '--w-note-mark': JSON.stringify(mark) });

/** A note's text as it prints, in an element with the note area's classes. */
export function noteElement(note: PMNode, mark: string): HTMLElement {
  const el = document.createElement('div');
  el.className = `w-body ${styles.text}`;
  for (const [name, value] of Object.entries(markStyle(mark))) el.style.setProperty(name, value);
  el.append(DOMSerializer.fromSchema(schema).serializeFragment(noteContent(note)));
  return el;
}

interface Measured {
  width: number;
  styles: Styles;
  height: number;
}

const measured = new WeakMap<object, Measured>();

/**
 * How tall a note prints at the body's text width, in CSS pixels at 100%.
 * Measured beside the body, where the document's styles apply, and kept
 * until the note, the width or the styles change.
 */
export function noteHeight(view: EditorView, note: PMNode): number {
  const host = view.dom.parentElement;
  const content = note.attrs.content as unknown;
  if (!host || typeof content !== 'object' || content === null) return 0;
  const width = parseFloat(getComputedStyle(view.dom).width);
  const { styles: docStyles } = docAttrs(view.state.doc);
  const known = measured.get(content);
  if (known?.width === width && known.styles === docStyles) return known.height;
  const el = noteElement(note, note.attrs.custom ? String(note.attrs.custom) : '1');
  Object.assign(el.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: `${String(width)}px`,
    visibility: 'hidden',
  });
  host.append(el);
  const rect = el.getBoundingClientRect();
  el.remove();
  const scale = rect.width / width;
  const height = scale > 0 ? rect.height / scale : 0;
  measured.set(content, { width, styles: docStyles, height });
  return height;
}

/** How Print Layout makes room for notes: as tall as they print, under a separator. */
export const noteLayout = { height: noteHeight, separator: NOTE_SEPARATOR };
