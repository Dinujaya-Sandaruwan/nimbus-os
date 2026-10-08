import { describe, expect, it } from 'vitest';

import type { Note } from '../../shared/model/note';
import { createWorkbook } from '../../shared/model/workbook';
import { roundTrip } from '../../shared/ooxml/extensionHarness';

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
