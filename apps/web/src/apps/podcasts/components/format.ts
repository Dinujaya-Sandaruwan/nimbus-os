/** Wording and numbers shown around episodes. */
import type { Progress } from '../library/store';

/** "1:02:03" or "4:05". */
export function formatTime(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** "1 hr 5 min", "42 min" or "30 sec". */
export function formatLength(seconds: number | undefined): string {
  if (!seconds || seconds < 0) return '';
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

/** What is left of an episode: "12 min left", or its length if not started. */
export function remaining(duration: number | undefined, progress: Progress | undefined): string {
  if (progress?.played) return 'Played';
  const length = duration ?? progress?.duration;
  if (!progress?.position || !length) return formatLength(length);
  const left = Math.max(0, length - progress.position);
  return `${formatLength(left) || '0 min'} left`;
}

const DAY = 86_400_000;

/** "Today", "Yesterday", "3 days ago", "12 Mar" or "12 Mar 2021". */
export function formatDate(ms: number, now = Date.now()): string {
  if (!ms) return '';
  const date = new Date(ms);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const days = Math.floor((today.getTime() - new Date(date).setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** "12.4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/** Two colours picked from a name, for artwork that hasn't loaded. */
export function placeholderColors(name: string): [string, string] {
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  return [`hsl(${hue} 60% 58%)`, `hsl(${(hue + 40) % 360} 55% 38%)`];
}

/** "S2 E14 · Trailer" style labels for an episode, if the feed numbers them. */
export function episodeLabel(episode: { season?: number; number?: number; type: string }): string {
  const parts = [
    episode.season ? `S${episode.season}` : '',
    episode.number ? `E${episode.number}` : '',
  ].filter(Boolean);
  const numbering = parts.join(' ');
  const kind = episode.type === 'trailer' ? 'Trailer' : episode.type === 'bonus' ? 'Bonus' : '';
  return [numbering, kind].filter(Boolean).join(' · ');
}

/** "1 show" / "3 shows". */
export function plural(count: number, noun: string, many = `${noun}s`): string {
  return `${count} ${count === 1 ? noun : many}`;
}
