import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchRemote } from '@/system/network/remote';

import {
  bestTranscript,
  chapterAt,
  clearExtras,
  cueAt,
  loadChapters,
  loadTranscript,
  parseCaptions,
  parseChapters,
  parseJsonTranscript,
} from './extras';

vi.mock('@/system/network/remote', async (original) => ({
  ...(await original<object>()),
  fetchRemote: vi.fn(),
}));

beforeEach(() => {
  clearExtras();
  vi.mocked(fetchRemote).mockReset();
});

describe('chapters', () => {
  it('reads chapters in order, naming untitled ones and skipping hidden ones', () => {
    const chapters = parseChapters({
      version: '1.2.0',
      chapters: [
        { startTime: 300, title: 'Second', img: 'https://img.example/2.jpg', url: 'javascript:x' },
        { startTime: 0 },
        { startTime: 150, title: 'Ad', toc: false },
        { startTime: 'soon', title: 'Broken' },
      ],
    });
    expect(chapters).toEqual([
      { start: 0, title: 'Chapter 1' },
      { start: 300, title: 'Second', image: 'https://img.example/2.jpg' },
    ]);
    expect(chapterAt(chapters, 299)?.start).toBe(0);
    expect(chapterAt(chapters, 300)?.title).toBe('Second');
    expect(parseChapters(null)).toEqual([]);
  });

  it('reads a chapters file once', async () => {
    vi.mocked(fetchRemote).mockImplementation((url) =>
      Promise.resolve({
        response: Response.json({ chapters: [{ startTime: 0, title: 'Intro' }] }),
        url,
        relayed: false,
      }),
    );
    await loadChapters('https://cdn.example/c.json');
    expect(await loadChapters('https://cdn.example/c.json')).toEqual([
      { start: 0, title: 'Intro' },
    ]);
    expect(fetchRemote).toHaveBeenCalledTimes(1);
  });
});

describe('transcripts', () => {
  it('reads WebVTT with speakers, joining a speaker’s lines', () => {
    const vtt = `WEBVTT

1
00:00:00.000 --> 00:00:02.500
<v Jane>Hello and welcome

00:00:02.500 --> 00:00:04.000
<v Jane>to the show.

00:00:04.000 --> 00:00:06.000
<v Sam>Thanks, <b>Jane</b>.`;
    expect(parseCaptions(vtt)).toEqual([
      { start: 0, end: 4, text: 'Hello and welcome to the show.', speaker: 'Jane' },
      { start: 4, end: 6, text: 'Thanks, Jane.', speaker: 'Sam' },
    ]);
  });

  it('reads SubRip, starting a new paragraph every half minute', () => {
    const srt = `1\r\n00:00:01,000 --> 00:00:05,000\r\nOne\r\n\r\n2\r\n00:00:20,000 --> 00:00:25,000\r\nTwo\r\n\r\n3\r\n00:00:40,000 --> 00:00:41,500\r\nThree\r\n`;
    expect(parseCaptions(srt)).toEqual([
      { start: 1, end: 25, text: 'One Two' },
      { start: 40, end: 41.5, text: 'Three' },
    ]);
  });

  it('reads JSON transcripts', () => {
    expect(
      parseJsonTranscript({
        segments: [
          { startTime: 0, endTime: 1, body: 'Hi', speaker: 'A' },
          { startTime: 1, endTime: 2, body: 'there', speaker: 'A' },
          { startTime: 2, body: '' },
        ],
      }),
    ).toEqual([{ start: 0, end: 2, text: 'Hi there', speaker: 'A' }]);
  });

  it('finds the line being spoken', () => {
    const cues = [
      { start: 0, text: 'a' },
      { start: 10, text: 'b' },
      { start: 20, text: 'c' },
    ];
    expect(cueAt(cues, 15)).toBe(1);
    expect(cueAt(cues, 25)).toBe(2);
    expect(cueAt([{ start: 5, text: 'a' }], 1)).toBe(-1);
  });

  it('picks a timed transcript in the listener’s language', () => {
    const list = [
      { url: 'https://t.example/a.html', type: 'text/html' },
      { url: 'https://t.example/fr.vtt', type: 'text/vtt', language: 'fr' },
      { url: 'https://t.example/en.srt', type: 'application/x-subrip', language: 'en' },
    ];
    expect(bestTranscript(list, 'en-GB')?.url).toBe('https://t.example/en.srt');
    expect(bestTranscript(list.slice(0, 1), 'en-GB')).toBeUndefined();
  });

  it('loads a transcript by its type', async () => {
    vi.mocked(fetchRemote).mockImplementation((url) =>
      Promise.resolve({
        response: new Response('WEBVTT\n\n00:00.000 --> 00:01.000\nHi'),
        url,
        relayed: false,
      }),
    );
    expect(await loadTranscript({ url: 'https://t.example/a.vtt', type: 'text/vtt' })).toEqual([
      { start: 0, end: 1, text: 'Hi' },
    ]);
  });
});
