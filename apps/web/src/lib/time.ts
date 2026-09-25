/** Date and time formatting shared by the menu bar, lock screen and apps. */

export interface ClockOptions {
  use24Hour?: boolean;
  seconds?: boolean;
}

export function formatClock(date: Date, { use24Hour = false, seconds = false }: ClockOptions = {}) {
  return date.toLocaleTimeString(undefined, {
    hour: use24Hour ? '2-digit' : 'numeric',
    minute: '2-digit',
    second: seconds ? '2-digit' : undefined,
    hour12: !use24Hour,
  });
}

/** Large lock screen clock: no AM/PM suffix, hours without padding. */
export function formatBigClock(date: Date, use24Hour = false): string {
  const hours = date.getHours();
  const shown = use24Hour ? hours : hours % 12 || 12;
  return `${shown}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function formatLongDate(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export function formatMenuBarDate(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "now", "3m ago", "2h ago", or a short date for older times. */
export function formatRelative(time: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 45) return 'now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
