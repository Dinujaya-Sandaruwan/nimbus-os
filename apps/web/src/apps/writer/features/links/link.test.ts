import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  destination,
  linkAt,
  markFollowed,
  mailto,
  normalizeAddress,
  parseMailto,
  removeLink,
  setLink,
  type LinkInput,
} from './link';

const link = (href: string) => [
  schema.marks.link.create({ href }),
  schema.marks.char_style.create({ id: 'Hyperlink' }),
];

function stateOf(paragraphs: PMNode[][], from: number, to = from) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(
    blank.attrs,
    paragraphs.map((content) => schema.nodes.paragraph.create({ style: 'Normal' }, content)),
  );
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

function apply(state: EditorState, command: typeof removeLink) {
  let next = state;
  const done = command(state, (tr) => (next = state.apply(tr)));
  return done ? next : null;
}

const input = (patch: Partial<LinkInput>): LinkInput => ({
  text: null,
  href: '',
  anchor: null,
  title: null,
  ...patch,
});

/** Each text run of the first paragraph with the link it carries. */
function runs(state: EditorState) {
  const out: [string, string | null, string | null][] = [];
  state.doc.child(0).forEach((node) => {
    const mark = schema.marks.link.isInSet(node.marks);
    const style = node.marks.find((m) => m.type === schema.marks.char_style);
    out.push([
      node.text ?? node.type.name,
      mark ? String(mark.attrs.href || `#${String(mark.attrs.anchor)}`) : null,
      style ? String(style.attrs.id) : null,
    ]);
  });
  return out;
}

describe('normalizeAddress', () => {
  it('adds the scheme Word assumes, and leaves paths alone', () => {
    expect(normalizeAddress(' www.example.com ')).toBe('http://www.example.com');
    expect(normalizeAddress('example.org/page')).toBe('http://example.org/page');
    expect(normalizeAddress('me@example.com')).toBe('mailto:me@example.com');
    expect(normalizeAddress('https://x.test')).toBe('https://x.test');
    expect(normalizeAddress('/home/user/notes.txt')).toBe('/home/user/notes.txt');
    expect(normalizeAddress('notes')).toBe('notes');
  });

  it('writes and reads e-mail links with a subject', () => {
    const href = mailto('me@example.com', 'Hi there');
    expect(href).toBe('mailto:me@example.com?subject=Hi%20there');
    expect(parseMailto(href)).toEqual({ address: 'me@example.com', subject: 'Hi there' });
  });
});

describe('setLink', () => {
  it('links the selected text in the Hyperlink style, cursor after it', () => {
    const next = apply(
      stateOf([[schema.text('see the site')]], 5, 13),
      setLink(input({ text: 'the site', href: 'http://a.test' })),
    );
    expect(next && runs(next)).toEqual([
      ['see ', null, null],
      ['the site', 'http://a.test', 'Hyperlink'],
    ]);
    expect(next?.selection.from).toBe(13);
    expect(next?.storedMarks).toEqual([]);
  });

  it('types the address in when nothing is selected', () => {
    const next = apply(
      stateOf([[schema.text('Go ')]], 4),
      setLink(input({ href: 'http://a.test' })),
    );
    expect(next && runs(next)).toEqual([
      ['Go ', null, null],
      ['http://a.test', 'http://a.test', 'Hyperlink'],
    ]);
  });

  it('edits the whole link from a cursor inside it, text and all', () => {
    const state = stateOf([[schema.text('a '), schema.text('old', link('http://old.test'))]], 4);
    expect(linkAt(state)).toMatchObject({ from: 3, to: 6, text: 'old', href: 'http://old.test' });
    const next = apply(state, setLink(input({ text: 'new', href: 'http://new.test' })));
    expect(next && runs(next)).toEqual([
      ['a ', null, null],
      ['new', 'http://new.test', 'Hyperlink'],
    ]);
  });

  it('links to a heading through a hidden bookmark at its start', () => {
    const blank = createDocument({ locale: 'en-US' });
    const doc = blank.type.create(blank.attrs, [
      schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('jump')),
      schema.nodes.paragraph.create({ style: 'Heading1' }, schema.text('Title')),
    ]);
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 5) });
    const next = apply(state, setLink(input({ text: 'jump', heading: 6 })));
    const bookmark = next?.doc.child(1).firstChild;
    expect(bookmark?.type).toBe(schema.nodes.bookmark);
    const name = String(bookmark?.attrs.name);
    expect(name).toMatch(/^_Toc\d{9}$/);
    expect(next && runs(next)).toEqual([['jump', `#${name}`, 'Hyperlink']]);
    expect(next && destination(next.doc, { href: '', anchor: name, title: null })).toEqual({
      kind: 'place',
      pos: 7,
    });
  });

  it('needs text or an address to insert', () => {
    expect(apply(stateOf([[schema.text('x')]], 1), setLink(input({})))).toBeNull();
  });
});

describe('removeLink and markFollowed', () => {
  it('takes the link and its style off, leaving the text', () => {
    const state = stateOf([[schema.text('old', link('http://old.test'))]], 2);
    const next = apply(state, removeLink);
    expect(next && runs(next)).toEqual([['old', null, null]]);
  });

  it('colours a followed link without an undo step', () => {
    const state = stateOf([[schema.text('old', link('http://old.test'))]], 2);
    const run = linkAt(state);
    const next = run && apply(state, markFollowed(run));
    expect(next && runs(next)).toEqual([['old', 'http://old.test', 'FollowedHyperlink']]);
  });

  it('knows where each kind of link goes', () => {
    const { doc } = stateOf([[schema.text('x')]], 1);
    const to = (href: string, anchor: string | null = null) =>
      destination(doc, { href, anchor, title: null });
    expect(to('https://a.test')).toEqual({ kind: 'web', url: 'https://a.test' });
    expect(to('mailto:a@b.test').kind).toBe('mail');
    expect(to('/home/user/a.txt')).toEqual({ kind: 'file', path: '/home/user/a.txt' });
    expect(to('', '_top')).toEqual({ kind: 'place', pos: 1 });
    expect(to('', 'nowhere').kind).toBe('missing');
  });
});
