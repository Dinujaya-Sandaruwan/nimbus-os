/** Sorting, filtering and formatting for System Monitor. */
import type { ProcessInfo } from '@/system/stats';

export type SortKey =
  'name' | 'cpu' | 'cpuTime' | 'threads' | 'pid' | 'user' | 'memory' | 'virtual';

export interface SortOrder {
  key: SortKey;
  direction: 1 | -1;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function value(process: ProcessInfo, key: SortKey): number | string {
  switch (key) {
    case 'name':
      return process.name;
    case 'cpu':
      return process.cpuPercent;
    case 'cpuTime':
      return process.cpuTime;
    case 'threads':
      return process.threads;
    case 'pid':
      return process.pid;
    case 'user':
      return process.user;
    case 'memory':
      return process.rss;
    case 'virtual':
      return process.vsize;
  }
}

export function sortProcesses(processes: ProcessInfo[], order: SortOrder): ProcessInfo[] {
  return [...processes].sort((a, b) => {
    const x = value(a, order.key);
    const y = value(b, order.key);
    const result =
      typeof x === 'string' && typeof y === 'string'
        ? collator.compare(x, y)
        : Number(x) - Number(y);
    // Ties fall back to the PID so rows do not jump between samples.
    return result * order.direction || a.pid - b.pid;
  });
}

export function filterProcesses(
  processes: ProcessInfo[],
  query: string,
  onlyUser: string | null,
): ProcessInfo[] {
  const q = query.trim().toLowerCase();
  return processes.filter(
    (p) =>
      (onlyUser === null || p.user === onlyUser) &&
      (!q ||
        p.name.toLowerCase().includes(q) ||
        p.cmd.toLowerCase().includes(q) ||
        String(p.pid) === q),
  );
}

/** CPU time like "1:02.35" (minutes) or "12.34" (seconds). */
export function formatCpuTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  if (minutes === 0) return rest.toFixed(2);
  const hours = Math.floor(minutes / 60);
  const mm = hours ? String(minutes % 60).padStart(2, '0') : String(minutes);
  const ss = rest.toFixed(2).padStart(5, '0');
  return hours ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Processes that must never be stopped from the desktop. */
export function isProtected(process: Pick<ProcessInfo, 'pid' | 'name'>): boolean {
  return process.pid === 1 || process.name === 'nimbus-agent';
}

const STATES: Record<string, string> = {
  R: 'Running',
  S: 'Sleeping',
  D: 'Waiting for disk',
  Z: 'Zombie',
  T: 'Stopped',
  t: 'Traced',
  I: 'Idle',
  X: 'Dead',
};

export function describeState(state: string): string {
  return STATES[state] ?? state;
}

/** Appends a sample, keeping the most recent `limit`. */
export function pushSample<T>(history: T[], sample: T, limit: number): T[] {
  const next = [...history, sample];
  return next.length > limit ? next.slice(next.length - limit) : next;
}
