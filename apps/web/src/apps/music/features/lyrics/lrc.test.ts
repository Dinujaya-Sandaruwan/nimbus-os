import { describe, expect, it } from 'vitest';

import { activeLine, lrcPath, parseLrc } from './lrc';

describe('parseLrc', () => {
  it('reads stamps of every precision and puts them in order', () => {
    const lyrics = parseLrc('[00:12.5]second\n[00:01]first\n[01:02.345]third');
    expect(lyrics.timed).toBe(true);
    expect(lyrics.lines).toEqual([
      { time: 1, text: 'first' },
      { time: 12.5, text: 'second' },
      { time: 62.345, text: 'third' },
    ]);
  });

  it('repeats a line with several stamps', () => {
    const { lines } = parseLrc('[00:10.00][00:30.00]chorus');
    expect(lines.map((l) => l.time)).toEqual([10, 30]);
    expect(lines.every((l) => l.text === 'chorus')).toBe(true);
  });

  it('skips the header and applies its offset', () => {
    const { lines } = parseLrc('[ar:Someone]\n[ti:Song]\n[offset:+500]\n[00:01.00]hello');
    expect(lines).toEqual([{ time: 1.5, text: 'hello' }]);
  });

  it('never goes below zero', () => {
    expect(parseLrc('[offset:-5000]\n[00:01.00]a').lines[0]?.time).toBe(0);
  });

  it('keeps plain text as it is, without the blank ends', () => {
    const lyrics = parseLrc('\n\nline one\n\nline two\n\n');
    expect(lyrics.timed).toBe(false);
    expect(lyrics.lines.map((l) => l.text)).toEqual(['line one', '', 'line two']);
  });

  it('copes with a byte order mark and Windows line ends', () => {
    expect(parseLrc('﻿[00:01.00]a\r\n[00:02.00]b').lines).toHaveLength(2);
  });
});

describe('activeLine', () => {
  const { lines } = parseLrc('[00:01]a\n[00:05]b\n[00:09]c');

  it('finds the line being sung', () => {
    expect(activeLine(lines, 0.5)).toBe(-1);
    expect(activeLine(lines, 1)).toBe(0);
    expect(activeLine(lines, 6)).toBe(1);
    expect(activeLine(lines, 100)).toBe(2);
  });
});

describe('lrcPath', () => {
  it('sits beside the song', () => {
    expect(lrcPath('/home/me/Music/Song.mp3')).toBe('/home/me/Music/Song.lrc');
    expect(lrcPath('/home/me/Music.d/Song')).toBeNull();
  });

  it('is never looked for on a stream', () => {
    expect(lrcPath('youtube:abc.def')).toBeNull();
  });
});
