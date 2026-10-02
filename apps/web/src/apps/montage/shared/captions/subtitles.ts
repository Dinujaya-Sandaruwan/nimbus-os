/**
 * Caption files: SubRip (`.srt`) and WebVTT (`.vtt`), read into cues and
 * written back out. Cues are timed in seconds; styling in the files, such
 * as tags and cue settings, is dropped on reading.
 */

export interface Cue {
  start: number;
  end: number;
  text: string;
}

export type SubtitleFormat = 'srt' | 'vtt';

/** `hh:mm:ss,mmm` (SRT) or `[hh:]mm:ss.mmm` (WebVTT) as seconds. */
function readTime(text: string): number | null {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(text.trim());
  if (!match) return null;
  const [, hours = '0', minutes = '0', seconds = '0', fraction = '0'] = match;
  return (
    Number(hours) * 3600 +
    Number(minutes) * 60 +
    Number(seconds) +
    Number(fraction.padEnd(3, '0')) / 1000
  );
}

/** Tags such as `<i>`, `<b>`, `<c.yellow>`, `<v Name>` and `{\an8}`, which captions here don't keep. */
const stripTags = (line: string) => line.replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, '');

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&nbsp;': ' ',
  '&lrm;': '‎',
  '&rlm;': '‏',
};

const unescape = (line: string) =>
  line.replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g, (e) => ENTITIES[e] ?? e);

/**
 * Reads SRT or WebVTT text, whichever it is, into cues in time order.
 * Blocks without a timing line, and WebVTT's NOTE, STYLE and REGION
 * blocks, are skipped.
 */
export function parseSubtitles(text: string): Cue[] {
  const blocks = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/);
  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n');
    const timing = lines.findIndex((line) => line.includes('-->'));
    if (timing < 0 || timing > 1) continue;
    const [from = '', rest = ''] = lines[timing]?.split('-->') ?? [];
    // WebVTT cue settings follow the end time, after a space.
    const start = readTime(from);
    const end = readTime(rest.trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null || end <= start) continue;
    const body = lines
      .slice(timing + 1)
      .map((line) => unescape(stripTags(line)).trimEnd())
      .join('\n')
      .trim();
    if (body) cues.push({ start, end, text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** Seconds as `hh:mm:ss,mmm`, or with a `.` for WebVTT. */
function writeTime(seconds: number, format: SubtitleFormat): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  const time = `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(
    Math.floor(ms / 1000) % 60,
  )}`;
  return `${time}${format === 'srt' ? ',' : '.'}${pad(ms % 1000, 3)}`;
}

/** Writes cues as an SRT or WebVTT file. */
export function formatSubtitles(cues: readonly Cue[], format: SubtitleFormat): string {
  const blocks = cues.map((cue, i) => {
    const timing = `${writeTime(cue.start, format)} --> ${writeTime(cue.end, format)}`;
    // A blank line would end the cue early, so empty lines in the text are dropped.
    const text = cue.text
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => (format === 'vtt' ? line.replace(/&/g, '&amp;').replace(/</g, '&lt;') : line))
      .join('\n');
    return format === 'srt' ? `${String(i + 1)}\n${timing}\n${text}` : `${timing}\n${text}`;
  });
  const body = blocks.join('\n\n');
  return format === 'vtt' ? `WEBVTT\n\n${body}\n` : `${body}\n`;
}
