/** Reads subtitle files into timed lines: SubRip, WebVTT and SubStation Alpha. */

export interface Cue {
  start: number;
  end: number;
  text: string;
}

/**
 * A file's text, whatever it was saved as. Subtitles from the internet are often in
 * UTF-16 or an old single-byte code page rather than UTF-8.
 */
export function decodeSubtitles(data: Uint8Array): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('windows-1252').decode(data);
  }
}

/** Seconds from "01:02:03,500", "02:03.500" or SubStation's "1:02:03.50". */
function seconds(stamp: string): number | null {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/.exec(stamp.trim());
  if (!match) return null;
  const [, hours, minutes, whole, part] = match;
  return (
    Number(hours ?? 0) * 3600 +
    Number(minutes) * 60 +
    Number(whole) +
    Number((part ?? '0').padEnd(3, '0')) / 1000
  );
}

/** Styling tags and escapes off, line breaks kept. */
function plainText(text: string): string {
  return text
    .replace(/\{[^}]*\}/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\\[Nn]/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function byTime(cues: Cue[]): Cue[] {
  return cues.filter((cue) => cue.text && cue.end > cue.start).sort((a, b) => a.start - b.start);
}

function parseBlocks(text: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split('\n');
    const timing = lines.findIndex((line) => line.includes('-->'));
    if (timing < 0) continue;
    const [from = '', to = ''] = (lines[timing] ?? '').split('-->');
    const start = seconds(from);
    // WebVTT puts settings after the end time.
    const end = seconds(to.trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null) continue;
    cues.push({ start, end, text: plainText(lines.slice(timing + 1).join('\n')) });
  }
  return byTime(cues);
}

function parseSubStation(text: string): Cue[] {
  const cues: Cue[] = [];
  let columns: string[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('Format:')) {
      columns = line
        .slice(7)
        .split(',')
        .map((name) => name.trim().toLowerCase());
    } else if (line.startsWith('Dialogue:')) {
      const startAt = columns.indexOf('start');
      const endAt = columns.indexOf('end');
      const textAt = columns.indexOf('text');
      if (startAt < 0 || endAt < 0 || textAt < 0) continue;
      // Only the last column can hold commas.
      const parts = line.slice(9).split(',');
      const start = seconds(parts[startAt] ?? '');
      const end = seconds(parts[endAt] ?? '');
      if (start === null || end === null) continue;
      cues.push({ start, end, text: plainText(parts.slice(textAt).join(',')) });
    }
  }
  return byTime(cues);
}

/** The lines in a subtitle file, in time order. Nothing usable gives an empty list. */
export function parseSubtitles(raw: string): Cue[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  return /^\[Script Info\]|^\[V4\+? Styles\]|^Dialogue:/m.test(text)
    ? parseSubStation(text)
    : parseBlocks(text);
}

/** The lines showing at `time`. Cues are in start order; overlaps come back together. */
/** Machine translation runs Sinhala sentences together with no space after the full stop. */
export function spaceSentences(line: string): string {
  return line.replace(/([.!?])(?=[\u0D80-\u0DFF])/g, '$1 ');
}

export function cuesAt(cues: Cue[], time: number): Cue[] {
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((cues[middle]?.start ?? Infinity) <= time) low = middle + 1;
    else high = middle;
  }
  const showing: Cue[] = [];
  // Long cues can start well before the ones around them, so look back a little.
  for (let index = low - 1; index >= 0 && index >= low - 8; index--) {
    const cue = cues[index];
    if (cue && cue.end > time) showing.unshift(cue);
  }
  return showing;
}
