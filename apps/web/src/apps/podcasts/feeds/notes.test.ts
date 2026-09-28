import { describe, expect, it } from 'vitest';

import { linksIn, readNotes } from './notes';

describe('readNotes', () => {
  it('keeps safe formatting and drops the rest', () => {
    const notes = readNotes(
      '<p>Hi <b>there</b><script>alert(1)</script><img src="x" onerror="alert(1)"></p>',
    );
    expect(notes).toEqual([
      {
        kind: 'p',
        children: [
          { kind: 'text', text: 'Hi ' },
          { kind: 'strong', children: [{ kind: 'text', text: 'there' }] },
        ],
      },
    ]);
  });

  it('only links to the web', () => {
    const notes = readNotes(
      '<a href="javascript:alert(1)">bad</a> <a href="https://ok.example">good</a>',
    );
    expect(notes[0]).toEqual({ kind: 'text', text: 'bad' });
    expect(linksIn(notes)).toEqual(['https://ok.example/']);
  });

  it('picks out timestamps, even ones written as links', () => {
    const notes = readNotes(
      '<p>Intro 0:45, main 1:02:03 and <a href="https://s.example#t=90">1:30</a></p>',
    );
    const times = notes[0] && 'children' in notes[0] ? notes[0].children : [];
    expect(times.filter((n) => n.kind === 'time')).toEqual([
      { kind: 'time', text: '0:45', seconds: 45 },
      { kind: 'time', text: '1:02:03', seconds: 3723 },
      { kind: 'time', text: '1:30', seconds: 90 },
    ]);
  });

  it('links bare addresses in plain-text notes', () => {
    const notes = readNotes('First line\nhttps://site.example/page.\n\nSecond paragraph');
    expect(notes).toHaveLength(2);
    expect(notes[0]).toEqual({
      kind: 'p',
      children: [
        { kind: 'text', text: 'First line' },
        { kind: 'break' },
        {
          kind: 'link',
          href: 'https://site.example/page',
          children: [{ kind: 'text', text: 'https://site.example/page' }],
        },
        { kind: 'text', text: '.' },
      ],
    });
  });
});
