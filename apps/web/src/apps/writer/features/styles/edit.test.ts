import type { Node as PMNode } from 'prosemirror-model';
import { AllSelection, EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';
import { characterStyle } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';

import { deleteStyle, nameProblem, renameStyle, setInGallery, updateToMatch } from './edit';

const { bold, font, italic } = schema.marks;

function stateOf(paragraphs: readonly PMNode[], from: number, to = from) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, paragraphs);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

function run(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

const style = (state: EditorState, id: string) => docAttrs(state.doc).styles.byId[id];

describe('updateToMatch', () => {
  it('folds a paragraph’s direct formatting into its style and takes it off the text', () => {
    const heading = schema.nodes.paragraph.create(
      { style: 'Heading1', props: { align: 'center' } },
      schema.text('Title', [bold.create(), font.create({ family: 'Georgia' })]),
    );
    const next = run(stateOf([heading], 2), updateToMatch('Heading1'));
    expect(style(next, 'Heading1')).toMatchObject({
      para: { align: 'center' },
      run: { bold: true, font: 'Georgia' },
    });
    expect(style(next, 'Heading1Char')?.run).toEqual(style(next, 'Heading1')?.run);
    expect(next.doc.child(0).attrs.props).toEqual({});
    expect(next.doc.child(0).firstChild?.marks).toEqual([]);
  });

  it('gives another style the selection’s formatting, and the selection that style', () => {
    const body = schema.nodes.paragraph.create(
      { style: 'Normal' },
      schema.text('Loud', [bold.create()]),
    );
    const next = run(stateOf([body], 1, 5), updateToMatch('Heading2'));
    expect(next.doc.child(0).attrs.style).toBe('Heading2');
    expect(style(next, 'Heading2')?.run?.bold).toBe(true);
    expect(next.doc.child(0).firstChild?.marks).toEqual([]);
  });

  it('reads the first paragraph’s formatting under Select All', () => {
    const body = schema.nodes.paragraph.create(
      { style: 'Normal', props: { align: 'center' } },
      schema.text('Loud', [bold.create()]),
    );
    const before = stateOf([body], 1);
    const all = before.apply(before.tr.setSelection(new AllSelection(before.doc)));
    const next = run(all, updateToMatch('Heading2'));
    expect(style(next, 'Heading2')?.para?.align).toBe('center');
    expect(next.doc.child(0).attrs).toMatchObject({ style: 'Heading2', props: {} });
  });

  it('adds the selected text’s direct formatting to its character style', () => {
    const body = schema.nodes.paragraph.create(null, [
      schema.text('plain '),
      schema.text('slanted', [italic.create(), schema.marks.char_style.create({ id: 'Strong' })]),
    ]);
    const next = run(stateOf([body], 7, 14), updateToMatch('Strong'));
    expect(style(next, 'Strong')?.run).toEqual({ bold: true, italic: true });
    const slanted = next.doc.child(0).child(1);
    expect(characterStyle(slanted.marks)).toBe('Strong');
    expect(italic.isInSet(slanted.marks)).toBeUndefined();
  });
});

describe('renameStyle', () => {
  const state = stateOf([schema.nodes.paragraph.create(null, schema.text('text'))], 1);

  it('renames a style and its linked character half', () => {
    const next = run(state, renameStyle('Heading1', 'Chapter'));
    expect(style(next, 'Heading1')?.name).toBe('Chapter');
    expect(style(next, 'Heading1Char')?.name).toBe('Chapter Char');
  });

  it('refuses a name another style has, or none', () => {
    const { styles } = docAttrs(state.doc);
    expect(nameProblem(styles, 'Heading1', 'normal')).toMatch(/already exists/);
    expect(nameProblem(styles, 'Heading1', ' ')).toMatch(/enter a name/);
    expect(nameProblem(styles, 'Heading1', 'Heading 1')).toBeNull();
    expect(renameStyle('Heading1', 'Title')(state)).toBe(false);
  });
});

describe('setInGallery', () => {
  it('takes a style out of the gallery and puts it back', () => {
    const state = stateOf([schema.nodes.paragraph.create(null, schema.text('text'))], 1);
    const hidden = run(state, setInGallery('Heading1', false));
    expect(style(hidden, 'Heading1')?.quick).toBe(false);
    expect(setInGallery('Heading1', false)(hidden)).toBe(false);
    expect(style(run(hidden, setInGallery('Heading1', true)), 'Heading1')?.quick).toBe(true);
  });
});

describe('deleteStyle', () => {
  const custom = (state: EditorState) => {
    const { styles } = docAttrs(state.doc);
    const byId = {
      ...styles.byId,
      Loud: {
        id: 'Loud',
        name: 'Loud',
        type: 'paragraph' as const,
        basedOn: 'Heading1',
        next: 'Loud',
        link: 'LoudChar',
        custom: true,
      },
      LoudChar: {
        id: 'LoudChar',
        name: 'Loud Char',
        type: 'character' as const,
        basedOn: 'DefaultParagraphFont',
        link: 'Loud',
        custom: true,
      },
      Louder: {
        id: 'Louder',
        name: 'Louder',
        type: 'paragraph' as const,
        basedOn: 'Loud',
        next: 'Loud',
        custom: true,
      },
    };
    return state.apply(state.tr.setDocAttribute('styles', { ...styles, byId }));
  };

  it('puts the style’s text back in Normal and rebases the styles on it', () => {
    const state = custom(
      stateOf(
        [
          schema.nodes.paragraph.create({ style: 'Loud' }, schema.text('one')),
          schema.nodes.paragraph.create(null, [
            schema.text('two', [schema.marks.char_style.create({ id: 'LoudChar' })]),
          ]),
        ],
        1,
      ),
    );
    const next = run(state, deleteStyle('LoudChar'));
    expect(style(next, 'Loud')).toBeUndefined();
    expect(style(next, 'LoudChar')).toBeUndefined();
    expect(style(next, 'Louder')).toMatchObject({ basedOn: 'Heading1', next: 'Normal' });
    expect(next.doc.child(0).attrs.style).toBe('Normal');
    expect(next.doc.child(1).firstChild?.marks).toEqual([]);
  });

  it('keeps the built-in styles', () => {
    const state = stateOf([schema.nodes.paragraph.create(null, schema.text('text'))], 1);
    expect(deleteStyle('Heading1')(state)).toBe(false);
  });
});
