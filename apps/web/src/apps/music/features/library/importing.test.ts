import { describe, expect, it } from 'vitest';

import { importSummary, isImportable } from './importing';

describe('importing', () => {
  it('takes songs and lyrics, and nothing else', () => {
    expect(isImportable('Song.MP3')).toBe(true);
    expect(isImportable('Song.lrc')).toBe(true);
    expect(isImportable('Notes.txt')).toBe(false);
  });

  it('counts songs but not lyric files', () => {
    expect(importSummary(['a.mp3', 'a.lrc'])).toBe('Added 1 song to My Music');
    expect(importSummary(['a.mp3', 'b.flac'])).toBe('Added 2 songs to My Music');
    expect(importSummary(['a.lrc'])).toBe('Those files aren’t songs Music can play.');
  });
});
