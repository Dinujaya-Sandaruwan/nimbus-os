/**
 * System statistics from the guest agent, with CPU usage derived from the
 * difference between consecutive samples.
 */
import { useEffect, useState } from 'react';

import { machine } from './vm/machine';

export interface RawProcess {
  pid: number;
  ppid: number;
  name: string;
  cmd: string;
  state: string;
  user: string;
  utime: number;
  stime: number;
  start: number;
  rss: number;
  vsize: number;
  threads: number;
  nice: number;
}

export interface RawStats {
  cpu: number[];
  hz: number;
  mem: {
    total: number;
    free: number;
    available: number;
    buffers: number;
    cached: number;
    shmem: number;
  };
  load: [number, number, number];
  uptime: number;
  net: { rx: number; tx: number; rxPackets: number; txPackets: number };
  procs: RawProcess[];
}

/**
 * The system's own programs as the desktop lists them. Their files in the image
 * keep their old name, since machines already saved depend on those paths.
 */
function shownName(text: string): string {
  return text.replaceAll('nimbus', 'pepol');
}

export interface ProcessInfo extends RawProcess {
  /** Share of one CPU used since the previous sample, 0–100. */
  cpuPercent: number;
  /** Seconds of CPU time used in total. */
  cpuTime: number;
}

export interface SystemStats {
  time: number;
  /** Overall CPU usage 0–100, split by user and system time. */
  cpu: { user: number; system: number; idle: number };
  memory: { total: number; used: number; cached: number; available: number };
  load: [number, number, number];
  uptime: number;
  network: { rx: number; tx: number; rxRate: number; txRate: number };
  processes: ProcessInfo[];
}

/** Combines a new raw sample with the previous one. */
export function deriveStats(
  raw: RawStats,
  previous: { raw: RawStats; time: number } | null,
  time: number,
): SystemStats {
  const [user = 0, nice = 0, system = 0, , , irq = 0, softirq = 0] = raw.cpu;
  let cpu = { user: 0, system: 0, idle: 100 };
  const prevByPid = new Map(previous?.raw.procs.map((p) => [p.pid, p]));
  let totalDelta = 0;
  if (previous) {
    const [pu = 0, pn = 0, ps = 0, , , pq = 0, pv = 0] = previous.raw.cpu;
    // The tickless guest kernel stops accounting idle time while it sleeps,
    // so the elapsed time comes from the uptime clock instead of the sum of
    // all CPU counters.
    totalDelta = Math.max(0, (raw.uptime - previous.raw.uptime) * raw.hz);
    if (totalDelta > 0) {
      const userDelta = user + nice - (pu + pn);
      const systemDelta = system + irq + softirq - (ps + pq + pv);
      const userShare = Math.min(100, (userDelta / totalDelta) * 100);
      const systemShare = Math.min(100 - userShare, (systemDelta / totalDelta) * 100);
      cpu = { user: userShare, system: systemShare, idle: 100 - userShare - systemShare };
    }
  }
  const elapsed = previous ? (time - previous.time) / 1000 : 0;
  const processes = raw.procs.map((p) => {
    const prev = prevByPid.get(p.pid);
    const ticks = prev ? p.utime + p.stime - (prev.utime + prev.stime) : 0;
    return {
      ...p,
      name: shownName(p.name),
      cmd: shownName(p.cmd),
      cpuPercent: totalDelta > 0 ? Math.min(100, (ticks / totalDelta) * 100) : 0,
      cpuTime: (p.utime + p.stime) / raw.hz,
    };
  });
  const cached = raw.mem.cached + raw.mem.buffers;
  return {
    time,
    cpu,
    memory: {
      total: raw.mem.total,
      used: raw.mem.total - raw.mem.available,
      cached,
      available: raw.mem.available,
    },
    load: raw.load,
    uptime: raw.uptime,
    network: {
      rx: raw.net.rx,
      tx: raw.net.tx,
      rxRate:
        previous && elapsed > 0 ? Math.max(0, (raw.net.rx - previous.raw.net.rx) / elapsed) : 0,
      txRate:
        previous && elapsed > 0 ? Math.max(0, (raw.net.tx - previous.raw.net.tx) / elapsed) : 0,
    },
    processes,
  };
}

/** Polls statistics while mounted. Returns null until the second sample. */
export function useSystemStats(interval = 2000, enabled = true): SystemStats | null {
  const [stats, setStats] = useState<SystemStats | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let previous: { raw: RawStats; time: number } | null = null;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const sample = async () => {
      if (machine.status !== 'running') return;
      const raw = await machine.agent.stats<RawStats>().catch(() => null);
      if (cancelled || !raw) return;
      const time = Date.now();
      if (previous) setStats(deriveStats(raw, previous, time));
      previous = { raw, time };
    };

    const loop = async () => {
      await sample();
      if (!cancelled) timer = setTimeout(() => void loop(), previous ? interval : 300);
    };
    void loop();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [interval, enabled]);

  return stats;
}
