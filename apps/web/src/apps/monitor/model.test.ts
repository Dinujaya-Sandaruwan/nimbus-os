import { describe, expect, it } from 'vitest';

import type { ProcessInfo } from '@/system/stats';

import {
  describeState,
  filterProcesses,
  formatCpuTime,
  isProtected,
  pushSample,
  sortProcesses,
} from './model';

function proc(pid: number, patch: Partial<ProcessInfo> = {}): ProcessInfo {
  return {
    pid,
    ppid: 1,
    name: `p${pid}`,
    cmd: '',
    state: 'S',
    user: 'root',
    utime: 0,
    stime: 0,
    start: 0,
    rss: 0,
    vsize: 0,
    threads: 1,
    nice: 0,
    cpuPercent: 0,
    cpuTime: 0,
    ...patch,
  };
}

describe('sortProcesses', () => {
  const list = [
    proc(3, { cpuPercent: 5, name: 'ash' }),
    proc(1, { cpuPercent: 5, name: 'init' }),
    proc(2, { cpuPercent: 9, name: 'Bash' }),
  ];

  it('sorts numbers and names, breaking ties by PID', () => {
    expect(sortProcesses(list, { key: 'cpu', direction: -1 }).map((p) => p.pid)).toEqual([2, 1, 3]);
    expect(sortProcesses(list, { key: 'name', direction: 1 }).map((p) => p.name)).toEqual([
      'ash',
      'Bash',
      'init',
    ]);
  });
});

describe('filterProcesses', () => {
  const list = [
    proc(10, { name: 'ash', user: 'user', cmd: '-ash' }),
    proc(11, { name: 'nimbus-agent', user: 'root' }),
  ];

  it('matches names, command lines and PIDs', () => {
    expect(filterProcesses(list, 'AGENT', null).map((p) => p.pid)).toEqual([11]);
    expect(filterProcesses(list, '-ash', null).map((p) => p.pid)).toEqual([10]);
    expect(filterProcesses(list, '11', null).map((p) => p.pid)).toEqual([11]);
  });

  it('limits to one user', () => {
    expect(filterProcesses(list, '', 'user').map((p) => p.pid)).toEqual([10]);
  });
});

describe('formatting', () => {
  it('formats CPU time', () => {
    expect(formatCpuTime(3.456)).toBe('3.46');
    expect(formatCpuTime(62.35)).toBe('1:02.35');
    expect(formatCpuTime(3723.5)).toBe('1:02:03.50');
  });

  it('describes states', () => {
    expect(describeState('R')).toBe('Running');
    expect(describeState('?')).toBe('?');
  });
});

describe('helpers', () => {
  it('protects init and the agent', () => {
    expect(isProtected({ pid: 1, name: 'init' })).toBe(true);
    expect(isProtected({ pid: 90, name: 'nimbus-agent' })).toBe(true);
    expect(isProtected({ pid: 90, name: 'top' })).toBe(false);
  });

  it('keeps a bounded history', () => {
    expect(pushSample([1, 2, 3], 4, 3)).toEqual([2, 3, 4]);
  });
});
