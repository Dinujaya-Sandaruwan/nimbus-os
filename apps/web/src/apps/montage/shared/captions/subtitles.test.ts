import { describe, expect, it } from 'vitest';

import { formatSubtitles, parseSubtitles } from './subtitles';

const SRT = `\uFEFF1
00:00:01,000 --> 00:00:03,500
Hello <i>there</i>

2
00:01:02,25 --> 00:01:04,000
Two lines
of text &amp; more
`;

const VTT = `WEBVTT - A film

NOTE This is a note

STYLE
::cue { color: yellow }

intro
00:01.000 --> 00:03.500 line:90% align:center
<v Jane>Hello</v> there

00:00:00.200 --> 00:00:00.900
{\\an8}First`;

describe('parseSubtitles', () => {
  it('reads SubRip cues', () => {
    expect(parseSubtitles(SRT)).toEqual([
      { start: 1, end: 3.5, text: 'Hello there' },
      { start: 62.25, end: 64, text: 'Two lines\nof text & more' },
    ]);
  });

  it('reads WebVTT cues in time order, skipping notes, styles and cue settings', () => {
    expect(parseSubtitles(VTT)).toEqual([
      { start: 0.2, end: 0.9, text: 'First' },
      { start: 1, end: 3.5, text: 'Hello there' },
    ]);
  });

  it('skips cues with broken or backwards times, and Windows line ends are fine', () => {
    const text =
      '1\r\n00:00:05,000 --> 00:00:04,000\r\nBackwards\r\n\r\n2\r\nnot a time --> x\r\nNo';
    expect(parseSubtitles(text)).toEqual([]);
  });
});

describe('formatSubtitles', () => {
  const cues = [
    { start: 0.5, end: 2, text: 'One\n\nwith a gap' },
    { start: 3661.25, end: 3662, text: 'A < B & C' },
  ];

  it('writes SubRip', () => {
    expect(formatSubtitles(cues, 'srt')).toBe(
      '1\n00:00:00,500 --> 00:00:02,000\nOne\nwith a gap\n\n2\n01:01:01,250 --> 01:01:02,000\nA < B & C\n',
    );
  });

  it('writes WebVTT that reads back the same', () => {
    const text = formatSubtitles(cues, 'vtt');
    expect(text.startsWith('WEBVTT\n\n00:00:00.500 --> 00:00:02.000\nOne\nwith a gap')).toBe(true);
    expect(text).toContain('A &lt; B &amp; C');
    expect(parseSubtitles(text)).toEqual([
      { start: 0.5, end: 2, text: 'One\nwith a gap' },
      { start: 3661.25, end: 3662, text: 'A < B & C' },
    ]);
  });
});
