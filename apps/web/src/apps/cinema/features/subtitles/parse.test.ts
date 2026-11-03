import { describe, expect, it } from 'vitest';

import { cuesAt, decodeSubtitles, parseSubtitles, spaceSentences } from './parse';

describe('parseSubtitles', () => {
  it('reads SubRip, with its tags off and Windows line ends', () => {
    const cues = parseSubtitles(
      '﻿1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Hello</i>\r\nthere\r\n\r\n' +
        '2\r\n01:02:03,000 --> 01:02:04,250\r\nඅපි යමු\r\n',
    );
    expect(cues).toEqual([
      { start: 1.5, end: 3, text: 'Hello\nthere' },
      { start: 3723, end: 3724.25, text: 'අපි යමු' },
    ]);
  });

  it('reads WebVTT, with settings after the time and no hours', () => {
    const cues = parseSubtitles(
      'WEBVTT\n\nNOTE a note\n\nintro\n00:05.000 --> 00:06.500 line:90%\nA &amp; B\n',
    );
    expect(cues).toEqual([{ start: 5, end: 6.5, text: 'A & B' }]);
  });

  it('reads SubStation Alpha, keeping commas in the words', () => {
    const cues = parseSubtitles(
      '[Script Info]\nTitle: x\n\n[Events]\n' +
        'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n' +
        'Dialogue: 0,0:00:02.00,0:00:03.50,Default,,0,0,0,,{\\i1}One, two\\NThree\n',
    );
    expect(cues).toEqual([{ start: 2, end: 3.5, text: 'One, two\nThree' }]);
  });

  it('skips what it cannot read and puts the rest in order', () => {
    const cues = parseSubtitles(
      '00:00:09,000 --> 00:00:10,000\nLate\n\nnot a cue\n\nbad --> worse\nNo\n\n' +
        '00:00:04,000 --> 00:00:03,000\nBackwards\n\n00:00:01,000 --> 00:00:02,000\nEarly\n',
    );
    expect(cues.map((cue) => cue.text)).toEqual(['Early', 'Late']);
    expect(parseSubtitles('')).toEqual([]);
  });
});

describe('spaceSentences', () => {
  it('parts Sinhala sentences that run together', () => {
    expect(spaceSentences('\u0DB8\u0DDA.\u0D9A\u0DD2')).toBe('\u0DB8\u0DDA. \u0D9A\u0DD2');
    expect(spaceSentences('\u0DB8\u0DDA?\u0D9A\u0DD2')).toBe('\u0DB8\u0DDA? \u0D9A\u0DD2');
  });

  it('leaves numbers and spaced sentences alone', () => {
    expect(spaceSentences('3.5 \u0DB8\u0DDA. \u0D9A\u0DD2')).toBe('3.5 \u0DB8\u0DDA. \u0D9A\u0DD2');
  });
});

describe('cuesAt', () => {
  const cues = [
    { start: 0, end: 10, text: 'long' },
    { start: 2, end: 3, text: 'a' },
    { start: 4, end: 5, text: 'b' },
  ];

  it('finds what shows at a time, overlaps included', () => {
    expect(cuesAt(cues, 2.5).map((cue) => cue.text)).toEqual(['long', 'a']);
    expect(cuesAt(cues, 3.5).map((cue) => cue.text)).toEqual(['long']);
    expect(cuesAt(cues, 11)).toEqual([]);
    expect(cuesAt([], 1)).toEqual([]);
  });

  it('treats a cue as over at its end time', () => {
    expect(cuesAt(cues, 5).map((cue) => cue.text)).toEqual(['long']);
  });
});

describe('decodeSubtitles', () => {
  it('reads UTF-8, UTF-16 and old code pages', () => {
    expect(decodeSubtitles(new TextEncoder().encode('සිංහල'))).toBe('සිංහල');
    expect(decodeSubtitles(new Uint8Array([0xff, 0xfe, 0x41, 0x00]))).toBe('﻿A'.slice(1));
    expect(decodeSubtitles(new Uint8Array([0xfe, 0xff, 0x00, 0x41]))).toBe('A');
    expect(decodeSubtitles(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café');
  });
});
