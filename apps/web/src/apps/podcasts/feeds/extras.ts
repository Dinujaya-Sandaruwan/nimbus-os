/**
 * Chapters and transcripts: the extras a feed can link to from an
 * episode (`podcast:chapters` and `podcast:transcript`), read into
 * simple timed lists for the episode page and the player.
 */
import { fetchRemote, RemoteError } from '@/system/network/remote';

import { untilAborted } from '../shared-request';

import type { Transcript } from './types';

export interface Chapter {
  /** Seconds in. */
  start: number;
  title: string;
  image?: string;
  url?: string;
}

export interface Cue {
  /** Seconds in. */
  start: number;
  end?: number;
  text: string;
  speaker?: string;
}

const safeUrl = (value: unknown): string | undefined =>
  typeof value === 'string' && /^https?:\/\//i.test(value) ? value : undefined;

/** Reads a JSON chapters file; chapters left out of the table of contents are skipped. */
export function parseChapters(json: unknown): Chapter[] {
  const list = (json as { chapters?: unknown } | null)?.chapters;
  if (!Array.isArray(list)) return [];
  const chapters: Chapter[] = [];
  for (const item of list as Record<string, unknown>[]) {
    const start = Number(item.startTime);
    if (!Number.isFinite(start) || start < 0 || item.toc === false) continue;
    const image = safeUrl(item.img);
    const url = safeUrl(item.url);
    chapters.push({
      start,
      title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : '',
      ...(image ? { image } : {}),
      ...(url ? { url } : {}),
    });
  }
  chapters.sort((a, b) => a.start - b.start);
  return chapters.map((c, i) => (c.title ? c : { ...c, title: `Chapter ${i + 1}` }));
}

/** The chapter playing at `time`, if any. */
export function chapterAt(chapters: Chapter[], time: number): Chapter | undefined {
  let current: Chapter | undefined;
  for (const chapter of chapters) {
    if (chapter.start > time) break;
    current = chapter;
  }
  return current;
}

/** "01:02:03.500" or "02:03,5" as seconds. */
function timestamp(value: string): number {
  const parts = value.trim().replace(',', '.').split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return NaN;
  return parts.reduce((total, n) => total * 60 + n, 0);
}

const CUE_TIME = /^\s*((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)/;

/** Reads WebVTT or SubRip captions. */
export function parseCaptions(source: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = source.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => CUE_TIME.test(line));
    if (at < 0) continue;
    const [, from = '', to = ''] = CUE_TIME.exec(lines[at] ?? '') ?? [];
    let text = lines
      .slice(at + 1)
      .join(' ')
      .trim();
    // WebVTT voice tags carry the speaker: <v Jane>Hello
    let speaker: string | undefined;
    const voice = /^<v(?:\.[\w.-]+)?\s+([^>]+)>/.exec(text);
    if (voice) speaker = voice[1]?.trim();
    text = text
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    cues.push({
      start: timestamp(from),
      end: timestamp(to),
      text,
      ...(speaker ? { speaker } : {}),
    });
  }
  return mergeSpeakers(cues);
}

/** Reads the Podcasting 2.0 JSON transcript format. */
export function parseJsonTranscript(json: unknown): Cue[] {
  const segments = (json as { segments?: unknown } | null)?.segments;
  if (!Array.isArray(segments)) return [];
  const cues: Cue[] = [];
  for (const segment of segments as Record<string, unknown>[]) {
    const start = Number(segment.startTime);
    const end = Number(segment.endTime);
    const text = typeof segment.body === 'string' ? segment.body.trim() : '';
    if (!Number.isFinite(start) || !text) continue;
    cues.push({
      start,
      ...(Number.isFinite(end) ? { end } : {}),
      text,
      ...(typeof segment.speaker === 'string' && segment.speaker
        ? { speaker: segment.speaker }
        : {}),
    });
  }
  return mergeSpeakers(cues);
}

/**
 * Joins captions into paragraphs of one speaker, at most about
 * PARAGRAPH seconds long, since caption files split speech every few words.
 */
const PARAGRAPH = 30;

function mergeSpeakers(cues: Cue[]): Cue[] {
  const merged: Cue[] = [];
  for (const cue of cues) {
    const last = merged.at(-1);
    if (last && cue.speaker === last.speaker && cue.start - last.start < PARAGRAPH) {
      last.text = `${last.text} ${cue.text}`;
      if (cue.end !== undefined) last.end = cue.end;
    } else {
      merged.push({ ...cue });
    }
  }
  return merged;
}

/** The cue being spoken at `time`, by index. */
export function cueAt(cues: Cue[], time: number): number {
  let lo = 0;
  let hi = cues.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((cues[mid]?.start ?? Infinity) <= time) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/** The transcript with timings to follow along with, in the listener's language if there is a choice. */
export function bestTranscript(
  transcripts: Transcript[],
  language = navigator.language,
): Transcript | undefined {
  const rank = (t: Transcript) =>
    !t.language || language.startsWith(t.language.split('-')[0] ?? '') ? 0 : 1;
  return transcripts
    .filter((t) => /vtt|srt|subrip|json/.test(t.type))
    .sort((a, b) => rank(a) - rank(b))[0];
}

async function read(url: string): Promise<Response> {
  const { response } = await fetchRemote(url);
  if (!response.ok) throw new RemoteError(`The site answered ${response.status}.`, response.status);
  return response;
}

const cache = new Map<string, Promise<unknown>>();

/** One shared read per key; `signal` only stops this caller waiting for it. */
function remember<T>(key: string, load: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  let pending = cache.get(key) as Promise<T> | undefined;
  if (!pending) {
    pending = load();
    cache.set(key, pending);
    pending.catch(() => cache.delete(key));
  }
  return untilAborted(pending, signal);
}

export function loadChapters(url: string, signal?: AbortSignal): Promise<Chapter[]> {
  return remember(
    `chapters:${url}`,
    async () => parseChapters(await (await read(url)).json()),
    signal,
  );
}

export function loadTranscript(transcript: Transcript, signal?: AbortSignal): Promise<Cue[]> {
  return remember(
    `transcript:${transcript.url}`,
    async () => {
      const response = await read(transcript.url);
      return transcript.type.includes('json')
        ? parseJsonTranscript(await response.json())
        : parseCaptions(await response.text());
    },
    signal,
  );
}

/** Forgets chapters and transcripts read so far (for tests). */
export function clearExtras(): void {
  cache.clear();
}
