const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const monthDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const monthDayYear = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** How long ago, short enough for the end of a row: "5 min", "Yesterday", "Mar 4". */
export function ageOf(time: number, now: number = Date.now()): string {
  const ago = now - time;
  if (ago < MINUTE) return 'Just now';
  if (ago < HOUR) return `${Math.floor(ago / MINUTE)} min`;
  // Counted in calendar days, so last night is yesterday even at 1 am.
  const days = Math.round((midnight(now) - midnight(time)) / (24 * HOUR));
  if (days <= 0) return `${Math.floor(ago / HOUR)} h`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days`;
  const sameYear = new Date(time).getFullYear() === new Date(now).getFullYear();
  return (sameYear ? monthDay : monthDayYear).format(time);
}
