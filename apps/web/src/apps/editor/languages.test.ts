import { describe, expect, it } from 'vitest';

import { languageForFile, languageName } from './languages';

const languages = [
  { id: 'javascript', extensions: ['.js', '.mjs'], aliases: ['JavaScript'] },
  { id: 'markdown', extensions: ['.md'], aliases: ['Markdown'] },
  { id: 'shell', extensions: ['.sh'], aliases: ['Shell'] },
  { id: 'ini', filenames: ['.editorconfig'], extensions: ['.ini'], aliases: ['Ini'] },
];

describe('languageForFile', () => {
  it('matches extensions case-insensitively', () => {
    expect(languageForFile('index.MJS', languages)).toBe('javascript');
    expect(languageForFile('README.md', languages)).toBe('markdown');
  });

  it('matches whole file names and special names', () => {
    expect(languageForFile('.editorconfig', languages)).toBe('ini');
    expect(languageForFile('.profile', languages)).toBe('shell');
  });

  it('falls back to plain text', () => {
    expect(languageForFile('notes', languages)).toBe('plaintext');
    expect(languageForFile('archive.xyz', languages)).toBe('plaintext');
  });

  it('names languages', () => {
    expect(languageName('javascript', languages)).toBe('JavaScript');
    expect(languageName('plaintext', languages)).toBe('Plain Text');
  });
});
