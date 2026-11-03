import { describe, expect, it, vi } from 'vitest';

vi.mock('./vm/machine', () => ({ machine: {} }));
const { deriveStats } = await import('./stats');

const base = {
  hz: 100,
  mem: { total: 1000, free: 400, available: 600, buffers: 10, cached: 90, shmem: 0 },
  load: [0, 0, 0] as [number, number, number],
  uptime: 10,
  net: { rx: 0, tx: 0, rxPackets: 0, txPackets: 0 },
};

describe('deriveStats', () => {
  it("lists the system's own programs under the OS's name", () => {
    const agent = {
      pid: 7,
      ppid: 1,
      name: 'nimbus-agent',
      cmd: '/usr/local/bin/nimbus-agent',
      state: 'S',
      user: 'root',
      utime: 0,
      stime: 0,
      start: 0,
      rss: 0,
      vsize: 0,
      threads: 1,
      nice: 0,
    };
    const stats = deriveStats({ ...base, cpu: [0, 0, 0, 0, 0, 0, 0, 0], procs: [agent] }, null, 0);
    expect(stats.processes[0]).toMatchObject({
      name: 'pepol-agent',
      cmd: '/usr/local/bin/pepol-agent',
    });
  });

  it('computes CPU against elapsed uptime, per-process usage and network rates', () => {
    const first = {
      ...base,
      cpu: [100, 0, 50, 850, 0, 0, 0, 0],
      procs: [
        {
          pid: 1,
          ppid: 0,
          name: 'init',
          cmd: '',
          state: 'S',
          user: 'root',
          utime: 10,
          stime: 0,
          start: 0,
          rss: 0,
          vsize: 0,
          threads: 1,
          nice: 0,
        },
      ],
    };
    const second = {
      ...base,
      uptime: 11,
      cpu: [150, 0, 75, 875, 0, 0, 0, 0],
      net: { rx: 2000, tx: 1000, rxPackets: 0, txPackets: 0 },
      procs: [{ ...first.procs[0]!, utime: 30 }],
    };
    const stats = deriveStats(second, { raw: first, time: 0 }, 2000);
    expect(stats.cpu.user).toBeCloseTo(50);
    expect(stats.cpu.system).toBeCloseTo(25);
    expect(stats.cpu.idle).toBeCloseTo(25);
    expect(stats.processes[0]?.cpuPercent).toBeCloseTo(20);
    expect(stats.memory.used).toBe(400);
    expect(stats.network.rxRate).toBe(1000);
  });
});
