import { describe, expect, it } from 'vitest';

import { typeOfEntry, typeOfName } from './types';

const entry = (name: string, type: 'file' | 'directory' | 'symlink' = 'file', mode = 0o644) => ({
  name,
  type,
  mode,
});

describe('file types', () => {
  it('detects types by extension', () => {
    expect(typeOfName('photo.JPG')).toMatchObject({ category: 'image', mime: 'image/jpeg' });
    expect(typeOfName('notes.md').kind).toBe('Markdown Document');
    expect(typeOfName('Makefile').category).toBe('code');
    expect(typeOfName('Report.docx')).toMatchObject({
      category: 'document',
      kind: 'Word Document',
    });
    expect(typeOfName('letter.odt').category).toBe('document');
    expect(typeOfName('Budget.XLSX')).toMatchObject({
      category: 'spreadsheet',
      kind: 'Excel Workbook',
    });
    expect(typeOfName('sales.ods').category).toBe('spreadsheet');
    expect(typeOfName('export.tsv')).toMatchObject({ category: 'data', kind: 'TSV Document' });
    expect(typeOfName('Novel.EPUB')).toMatchObject({
      category: 'ebook',
      kind: 'EPUB Book',
      mime: 'application/epub+zip',
    });
  });

  it('treats folders, executables and aliases specially', () => {
    expect(typeOfEntry(entry('Documents', 'directory')).category).toBe('folder');
    expect(typeOfEntry(entry('busybox', 'file', 0o755)).kind).toBe('Unix Executable');
    expect(typeOfEntry({ ...entry('bin', 'symlink'), targetType: 'directory' }).kind).toBe('Alias');
  });
});
