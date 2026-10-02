import { undo } from 'prosemirror-history';
import { TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../model/document';
import { schema } from '../model/schema';

import { basePlugins, insertLineBreak, insertPageBreak, insertTab, splitParagraph } from './base';
import { keyLabel, withCtrl } from './keys';
import { createWriterStore, isDirty, openDialog, togglePane } from './store';

function store(text: string, style = 'Normal') {
  const doc = createDocument({ locale: 'en-US' });
  const paragraph = schema.nodes.paragraph.create(
    { style, props: { align: 'center' } },
    schema.text(text, [schema.marks.bold.create()]),
  );
  const writer = createWriterStore(
    doc.copy(doc.content.replaceChild(0, paragraph)),
    basePlugins(),
    null,
    'Document1',
  );
  return writer;
}

function cursorAt(writer: ReturnType<typeof store>, pos: number) {
  const { editor, apply } = writer.getState();
  apply(editor.tr.setSelection(TextSelection.create(editor.doc, pos)));
}

describe('Writer editing', () => {
  it('starts on the next style at the end of a heading and keeps formatting', () => {
    const writer = store('Title', 'Heading1');
    cursorAt(writer, 6);
    expect(writer.getState().run(splitParagraph, false)).toBe(true);
    const { doc, storedMarks } = writer.getState().editor;
    expect(doc.childCount).toBe(2);
    expect(doc.child(1).attrs.style).toBe('Normal');
    expect(doc.child(1).attrs.props).toEqual({ align: 'center' });
    expect(storedMarks?.map((mark) => mark.type.name)).toEqual(['bold']);
  });

  it('keeps the style when splitting inside a paragraph', () => {
    const writer = store('Heading text', 'Heading1');
    cursorAt(writer, 4);
    writer.getState().run(splitParagraph, false);
    const { doc } = writer.getState().editor;
    expect(doc.child(0).textContent).toBe('Hea');
    expect(doc.child(1).attrs.style).toBe('Heading1');
  });

  it('breaks lines inside a paragraph', () => {
    const writer = store('ab');
    cursorAt(writer, 2);
    writer.getState().run(insertLineBreak, false);
    expect(writer.getState().editor.doc.child(0).childCount).toBe(3);
  });

  it('types tabs as tab characters', () => {
    const writer = store('ab');
    cursorAt(writer, 2);
    writer.getState().run(insertTab, false);
    const paragraph = writer.getState().editor.doc.child(0);
    expect(paragraph.child(1).type.name).toBe('tab');
    expect(paragraph.textBetween(0, paragraph.content.size, '', (leaf) => leaf.type.name)).toBe(
      'atabb',
    );
  });

  it('splits the paragraph around a page break, keeping its formatting', () => {
    const writer = store('Before after');
    cursorAt(writer, 7);
    writer.getState().run(insertPageBreak, false);
    const { doc, selection } = writer.getState().editor;
    expect(doc.childCount).toBe(3);
    expect(doc.child(0).textContent).toBe('Before');
    expect(doc.child(1).type.name).toBe('page_break');
    expect(doc.child(2).textContent).toBe(' after');
    expect(doc.child(2).attrs.props).toEqual({ align: 'center' });
    expect(selection.$from.parent).toBe(doc.child(2));
    expect(selection.$from.parentOffset).toBe(0);
  });

  it('moves a whole paragraph down with a page break at its start', () => {
    const writer = store('Moved');
    cursorAt(writer, 1);
    writer.getState().run(insertPageBreak, false);
    const { doc } = writer.getState().editor;
    expect(doc.childCount).toBe(2);
    expect(doc.child(0).type.name).toBe('page_break');
    expect(doc.child(1).textContent).toBe('Moved');
  });

  it('tracks unsaved changes and undoes them', () => {
    const writer = store('ab');
    expect(isDirty(writer.getState())).toBe(false);
    const { editor, apply } = writer.getState();
    apply(editor.tr.insertText('c', 3));
    expect(isDirty(writer.getState())).toBe(true);
    writer.getState().run(undo, false);
    expect(isDirty(writer.getState())).toBe(false);
    writer.getState().markSaved('/home/user/a.docx', 'a.docx');
    expect(writer.getState().path).toBe('/home/user/a.docx');
  });

  it('opens dialogs from commands without touching the document or its undo', () => {
    const writer = store('ab');
    expect(writer.getState().run(openDialog('font'), false)).toBe(true);
    expect(writer.getState().dialog).toBe('font');
    expect(isDirty(writer.getState())).toBe(false);
    expect(undo(writer.getState().editor)).toBe(false);
  });

  it('shows a task pane, and hides it when toggled again, without touching the undo', () => {
    const writer = store('ab');
    writer.getState().run(togglePane('styles'), false);
    expect(writer.getState().pane).toBe('styles');
    expect(undo(writer.getState().editor)).toBe(false);
    writer.getState().run(togglePane('styles'), false);
    expect(writer.getState().pane).toBeNull();
  });
});

describe('Writer shortcuts', () => {
  it('answers Ctrl as well as Mod, and labels keys as Word does', () => {
    const command = () => true;
    expect(Object.keys(withCtrl({ 'Mod-b': command, Tab: command }))).toEqual([
      'Mod-b',
      'Ctrl-b',
      'Tab',
    ]);
    expect(keyLabel('Mod-Shift-z')).toBe('Ctrl+Shift+Z');
    expect(keyLabel('Mod--')).toBe('Ctrl+-');
  });
});
