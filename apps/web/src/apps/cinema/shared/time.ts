/** "1:02:03", or "2:03" under an hour. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

/** "1 hr 48 min", for a film's running time, or "1:30" for a clip too short to round. */
export function runtime(seconds: number): string {
  if (seconds < 600) return clock(seconds);
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} hr ${rest} min` : `${minutes / 60} hr`;
}

/** The chapter playing at `time`, or null. Chapters are in start order. */
export function chapterAt<T extends { start: number }>(chapters: T[], time: number): T | null {
  let found: T | null = null;
  for (const chapter of chapters) {
    if (chapter.start > time) break;
    found = chapter;
  }
  return found;
}

/** Whether to pick up where the viewer left off: not in the first moments or the credits. */
export function worthResuming(position: number, duration: number): boolean {
  return position > 30 && duration > 0 && position < duration * 0.95 && duration - position > 30;
}
