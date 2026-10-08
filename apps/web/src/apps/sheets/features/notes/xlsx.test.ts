import { describe, expect, it } from 'vitest';

import type { CommentThread } from '../../shared/model/comment';
import type { Note } from '../../shared/model/note';
import { createWorkbook } from '../../shared/model/workbook';
import { roundTrip } from '../../shared/ooxml/extensionHarness';

import { personId, PERSONS_PATH, REL_PERSON, REL_THREADED } from './threadsXlsx';
import { notesXlsx, REL_COMMENTS, REL_VML } from './xlsx';

function withNotes(notes: Note[]) {
  const workbook = createWorkbook();
  workbook.sheets[0]!.notes = notes;
  return roundTrip(workbook, [notesXlsx]);
}

describe('notes in .xlsx', () => {
  it('writes the comments part and the drawing Excel shows them with', () => {
    const { file } = withNotes([{ row: 1, col: 2, author: 'Ada & Bo', text: 'Check <this>' }]);
    expect(file.sheets[0]).toContain('<legacyDrawing r:id="rId2"/>');
    expect(file.rels.get('xl/worksheets/sheet1.xml')).toEqual([
      { id: 'rId1', type: REL_COMMENTS, target: 'xl/comments1.xml', external: false },
      { id: 'rId2', type: REL_VML, target: 'xl/drawings/vmlDrawing1.vml', external: false },
    ]);
    const comments = String(file.parts.get('xl/comments1.xml')?.data);
    expect(comments).toContain('<authors><author>Ada &amp; Bo</author></authors>');
    expect(comments).toContain('<comment ref="C2" authorId="0">');
    expect(comments).toContain('<b/>');
    expect(comments).toContain('Check &lt;this&gt;');
    const vml = new TextDecoder().decode(
      file.parts.get('xl/drawings/vmlDrawing1.vml')?.data as Uint8Array,
    );
    expect(vml).toContain('<x:Row>1</x:Row><x:Column>2</x:Column></x:ClientData>');
  });

  it('round-trips authors, text over lines and notes shown all the time', () => {
    const notes: Note[] = [
      { row: 0, col: 0, author: 'Ada', text: 'One\nTwo', visible: true },
      { row: 3, col: 1, author: 'Bo', text: '' },
      { row: 5, col: 0, author: '', text: 'Unsigned' },
    ];
    expect(withNotes(notes).workbook.sheets[0]!.notes).toEqual(notes);
  });

  it('writes nothing for a sheet without notes', () => {
    const { file } = withNotes([]);
    expect(file.sheets[0]).not.toContain('legacyDrawing');
    expect(file.parts.size).toBe(0);
  });
});

describe('comment threads in .xlsx', () => {
  const threads: CommentThread[] = [
    {
      row: 0,
      col: 1,
      resolved: true,
      posts: [
        {
          id: '{A}',
          author: 'Ada & Bo',
          text: 'Is <this> right?',
          date: '2026-10-01T09:00:00.000Z',
        },
        { id: '{B}', author: 'Cy', text: 'Yes\nsure', date: '2026-10-01T10:30:00.000Z' },
      ],
    },
    {
      row: 2,
      col: 0,
      posts: [{ id: '{C}', author: 'Cy', text: 'Later', date: '2026-10-02T08:00:00.000Z' }],
    },
  ];

  function withThreads(notes: Note[] = []) {
    const workbook = createWorkbook();
    workbook.sheets[0]!.comments = threads;
    workbook.sheets[0]!.notes = notes;
    return roundTrip(workbook, [notesXlsx]);
  }

  it('writes the threads, the people who posted and a stand-in note for each', () => {
    const { file } = withThreads();
    expect(file.rels.get('xl/workbook.xml')).toEqual([
      { id: 'rId1', type: REL_PERSON, target: PERSONS_PATH, external: false },
    ]);
    const persons = String(file.parts.get(PERSONS_PATH)?.data);
    expect(persons).toContain(
      `<person displayName="Ada &amp; Bo" id="${personId('Ada & Bo')}" userId="Ada &amp; Bo" providerId="None"/>`,
    );
    expect(file.rels.get('xl/worksheets/sheet1.xml')?.map((rel) => rel.type)).toEqual([
      REL_THREADED,
      REL_COMMENTS,
      REL_VML,
    ]);
    const xml = String(file.parts.get('xl/threadedComments/threadedComment1.xml')?.data);
    expect(xml).toContain(
      `<threadedComment ref="B1" dT="2026-10-01T09:00:00.000Z" personId="${personId('Ada & Bo')}" id="{A}" done="1">`,
    );
    expect(xml).toContain(`personId="${personId('Cy')}" id="{B}" parentId="{A}">`);
    expect(xml).toContain('Is &lt;this&gt; right?');
    const legacy = String(file.parts.get('xl/comments1.xml')?.data);
    expect(legacy).toContain('<author>tc={A}</author>');
    expect(legacy).toContain('[Threaded comment]');
  });

  it('round-trips threads beside notes, leaving the stand-ins out', () => {
    const note: Note = { row: 1, col: 1, author: 'Ada', text: 'A note' };
    const sheet = withThreads([note]).workbook.sheets[0]!;
    expect(sheet.comments).toEqual(threads);
    expect(sheet.notes).toEqual([note]);
  });

  it('gives each person the same id everywhere', () => {
    expect(personId('Ada')).toBe(personId('Ada'));
    expect(personId('Ada')).not.toBe(personId('Bo'));
    expect(personId('Ada')).toMatch(/^\{[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}\}$/);
  });
});
