import { describe, expect, it } from 'vitest';

import { isWordFile, withDocx } from './io';

describe('file names', () => {
  it('knows Word documents by their extension', () => {
    expect(isWordFile('Report.docx')).toBe(true);
    expect(isWordFile('REPORT.DOCX')).toBe(true);
    expect(isWordFile('Report.doc')).toBe(false);
    expect(isWordFile('Report.docx.txt')).toBe(false);
  });

  it('gives a name to save as the .docx extension', () => {
    expect(withDocx('Document1')).toBe('Document1.docx');
    expect(withDocx('Letter.docx')).toBe('Letter.docx');
    expect(withDocx('Notes.txt')).toBe('Notes.docx');
  });
});
