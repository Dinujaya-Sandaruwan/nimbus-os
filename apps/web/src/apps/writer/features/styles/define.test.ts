import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';
import { characterStyle } from '../../shared/model/runs';
import { schema } from '../../shared/model/schema';

import {
  baseChoices,
  describeDraft,
  draftOf,
  draftProblem,
  newDraft,
  saveStyle,
  styleId,
} from './define';

const { bold } = schema.marks;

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

/** A centred Normal paragraph of bold "Loud", with the cursor in it. */
const loud = () =>
  stateOf(
    [
      schema.nodes.paragraph.create(
        { style: 'Normal', props: { align: 'center' } },
        schema.text('Loud', [bold.create()]),
      ),
    ],
    2,
  );

describe('style drafts', () => {
  it('drafts a new linked style from the formatting at the selection', () => {
    expect(newDraft(loud())).toEqual({
      name: 'Style1',
      kind: 'linked',
      basedOn: 'Normal',
      next: '',
      para: { align: 'center' },
      run: { bold: true },
      quick: true,
    });
  });

  it('drafts a style as it is, for Modify', () => {
    const { styles } = docAttrs(loud().doc);
    expect(draftOf(styles, 'Heading1')).toMatchObject({
      name: 'Heading 1',
      kind: 'linked',
      basedOn: 'Normal',
      quick: true,
    });
    expect(draftOf(styles, 'Heading1Char')?.name).toBe('Heading 1');
    expect(draftOf(styles, 'Strong')?.kind).toBe('character');
  });

  it('offers no base that would make a loop', () => {
    const { styles } = docAttrs(loud().doc);
    const ids = baseChoices(styles, 'linked', 'Normal').map((style) => style.id);
    expect(ids).not.toContain('Normal');
    expect(ids).not.toContain('Heading1');
    expect(ids).not.toContain('Strong');
  });

  it('describes a style as Word does under its preview', () => {
    const state = loud();
    const { styles, theme } = docAttrs(state.doc);
    expect(describeDraft(styles, theme, newDraft(state))).toEqual([
      'Font: Bold, Centered, Style: Linked, Show in the Styles gallery',
      'Based on: Normal',
      'Following style: Style1',
    ]);
  });

  it('makes ids from names, clear of the ones taken', () => {
    const { styles } = docAttrs(loud().doc);
    expect(styleId(styles, 'My quote')).toBe('Myquote');
    expect(styleId(styles, 'Heading 1')).toBe('Heading11');
    expect(draftProblem(styles, { ...newDraft(loud()), name: 'Title' }, null)).toMatch(/exists/);
  });
});

describe('saveStyle', () => {
  it('creates the style with its character half, and puts it on the selection', () => {
    const state = loud();
    const next = run(state, saveStyle({ ...newDraft(state), name: 'Shout' }, null));
    const { byId } = docAttrs(next.doc).styles;
    expect(byId.Shout).toMatchObject({
      type: 'paragraph',
      basedOn: 'Normal',
      next: 'Shout',
      link: 'ShoutChar',
      para: { align: 'center' },
      run: { bold: true },
      quick: true,
      custom: true,
    });
    expect(byId.ShoutChar).toMatchObject({
      name: 'Shout Char',
      link: 'Shout',
      run: { bold: true },
    });
    const paragraph = next.doc.child(0);
    expect(paragraph.attrs).toMatchObject({ style: 'Shout', props: {} });
    expect(paragraph.firstChild?.marks).toEqual([]);
  });

  it('creates a character style on the word at the cursor', () => {
    const state = loud();
    const draft = { ...newDraft(state), name: 'Loud', kind: 'character' as const, basedOn: '' };
    const next = run(state, saveStyle(draft, null));
    expect(docAttrs(next.doc).styles.byId.Loud).toMatchObject({
      type: 'character',
      basedOn: 'DefaultParagraphFont',
    });
    expect(characterStyle(next.doc.child(0).firstChild?.marks ?? [])).toBe('Loud');
  });

  it('modifies a style without touching the text', () => {
    const state = loud();
    const { styles } = docAttrs(state.doc);
    const draft = draftOf(styles, 'Heading1');
    if (!draft) throw new Error('Heading 1 is built in');
    const next = run(
      state,
      saveStyle({ ...draft, run: { ...draft.run, italic: true } }, 'Heading1'),
    );
    const { byId } = docAttrs(next.doc).styles;
    expect(byId.Heading1?.run?.italic).toBe(true);
    expect(byId.Heading1Char?.run?.italic).toBe(true);
    expect(byId.Heading1?.custom).toBeUndefined();
    expect(next.doc.eq(state.doc.type.create(next.doc.attrs, state.doc.content))).toBe(true);
  });
});
