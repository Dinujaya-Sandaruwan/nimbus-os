import { AnimatePresence, motion } from 'framer-motion';
import { Info, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { formatBytes, formatDuration } from '@/lib/format';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';
import { useSessionStore } from '@/stores/session';
import { fs } from '@/system/fs';
import { useSystemStats, type ProcessInfo, type SystemStats } from '@/system/stats';
import { SIGNALS } from '@/system/vm/agent';
import { machine } from '@/system/vm/machine';

import { Chart } from './Chart';
import {
  describeState,
  filterProcesses,
  formatCpuTime,
  isProtected,
  pushSample,
  sortProcesses,
  type SortKey,
  type SortOrder,
} from './model';
import styles from './Monitor.module.css';

type Tab = 'cpu' | 'memory' | 'network' | 'disk';

const HISTORY = 60;
const TAB_LABELS: Record<Tab, string> = {
  cpu: 'CPU',
  memory: 'Memory',
  network: 'Network',
  disk: 'Disk',
};
const USER_COLOR = 'hsl(0 78% 58%)';
const SYSTEM_COLOR = 'hsl(212 90% 56%)';
const IN_COLOR = 'hsl(212 90% 56%)';
const OUT_COLOR = 'hsl(0 78% 58%)';
const MEMORY_COLOR = 'hsl(140 60% 45%)';

interface Column {
  key: SortKey;
  label: string;
  numeric?: boolean;
  render: (p: ProcessInfo) => string;
}

const NAME: Column = { key: 'name', label: 'Process Name', render: (p) => p.name };
const PID: Column = { key: 'pid', label: 'PID', numeric: true, render: (p) => String(p.pid) };
const USER: Column = { key: 'user', label: 'User', render: (p) => p.user };

const COLUMNS: Record<Tab, Column[]> = {
  cpu: [
    NAME,
    { key: 'cpu', label: '% CPU', numeric: true, render: (p) => p.cpuPercent.toFixed(1) },
    { key: 'cpuTime', label: 'CPU Time', numeric: true, render: (p) => formatCpuTime(p.cpuTime) },
    { key: 'threads', label: 'Threads', numeric: true, render: (p) => String(p.threads) },
    PID,
    USER,
  ],
  memory: [
    NAME,
    // Kernel threads have no memory of their own.
    {
      key: 'memory',
      label: 'Memory',
      numeric: true,
      render: (p) => (p.rss ? formatBytes(p.rss) : '—'),
    },
    {
      key: 'virtual',
      label: 'Virtual',
      numeric: true,
      render: (p) => (p.vsize ? formatBytes(p.vsize) : '—'),
    },
    { key: 'threads', label: 'Threads', numeric: true, render: (p) => String(p.threads) },
    PID,
    USER,
  ],
  network: [NAME, PID, USER],
  disk: [NAME, PID, USER],
};

const DEFAULT_SORT: Record<Tab, SortOrder> = {
  cpu: { key: 'cpu', direction: -1 },
  memory: { key: 'memory', direction: -1 },
  network: { key: 'name', direction: 1 },
  disk: { key: 'name', direction: 1 },
};

function rate(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}

function Fact({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <>
      <dt>
        {color && <span className={styles.swatch} style={{ background: color }} />}
        {label}
      </dt>
      <dd>{value}</dd>
    </>
  );
}

function useHistory(stats: SystemStats | null) {
  const [history, setHistory] = useState<SystemStats[]>([]);
  const last = useRef<SystemStats | null>(null);
  useEffect(() => {
    if (!stats || stats === last.current) return;
    last.current = stats;
    // One sample per stats update; the timer lives in useSystemStats.
    queueMicrotask(() => setHistory((h) => pushSample(h, stats, HISTORY)));
  }, [stats]);
  return history;
}

interface DiskUsage {
  files: number;
  saved: number | null;
  /** Browser storage for this site, which holds the saved session. */
  storage: { usage: number; quota: number } | null;
}

function useDiskUsage(active: boolean) {
  const [usage, setUsage] = useState<DiskUsage | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void Promise.all([
      fs.usage(),
      machine.savedState().catch(() => null),
      navigator.storage.estimate().catch(() => null),
    ]).then(([files, saved, estimate]) => {
      if (cancelled) return;
      setUsage({
        files,
        saved: saved?.size ?? null,
        storage:
          estimate?.usage !== undefined && estimate.quota !== undefined
            ? { usage: estimate.usage, quota: estimate.quota }
            : null,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [active]);
  return usage;
}

function Footer({ tab, history }: { tab: Tab; history: SystemStats[] }) {
  const latest = history.at(-1);
  const disk = useDiskUsage(tab === 'disk');
  if (!latest) return <div className={styles.footer} />;

  if (tab === 'cpu') {
    const threads = latest.processes.reduce((sum, p) => sum + p.threads, 0);
    return (
      <div className={styles.footer}>
        <dl className={styles.facts}>
          <Fact label="System" value={`${latest.cpu.system.toFixed(1)}%`} color={SYSTEM_COLOR} />
          <Fact label="User" value={`${latest.cpu.user.toFixed(1)}%`} color={USER_COLOR} />
          <Fact label="Idle" value={`${latest.cpu.idle.toFixed(1)}%`} />
          <Fact label="Load" value={latest.load.map((l) => l.toFixed(2)).join('  ')} />
        </dl>
        <div className={styles.graph}>
          <Chart
            label="CPU load"
            length={HISTORY}
            max={100}
            stacked
            series={[
              { label: 'System', color: SYSTEM_COLOR, values: history.map((s) => s.cpu.system) },
              { label: 'User', color: USER_COLOR, values: history.map((s) => s.cpu.user) },
            ]}
          />
          <span>CPU Load</span>
        </div>
        <dl className={styles.facts}>
          <Fact label="Processes" value={String(latest.processes.length)} />
          <Fact label="Threads" value={String(threads)} />
          <Fact label="Uptime" value={formatDuration(latest.uptime)} />
        </dl>
      </div>
    );
  }

  if (tab === 'memory') {
    const { total, used, cached, available } = latest.memory;
    return (
      <div className={styles.footer}>
        <dl className={styles.facts}>
          <Fact label="Physical Memory" value={formatBytes(total)} />
          <Fact label="Memory Used" value={formatBytes(used)} color={MEMORY_COLOR} />
          <Fact label="Cached Files" value={formatBytes(cached)} />
          <Fact label="Available" value={formatBytes(available)} />
        </dl>
        <div className={styles.graph}>
          <Chart
            label="Memory used"
            length={HISTORY}
            max={total}
            series={[
              { label: 'Used', color: MEMORY_COLOR, values: history.map((s) => s.memory.used) },
            ]}
          />
          <span>Memory Used</span>
        </div>
      </div>
    );
  }

  if (tab === 'network') {
    return (
      <div className={styles.footer}>
        <dl className={styles.facts}>
          <Fact label="Data received" value={formatBytes(latest.network.rx)} color={IN_COLOR} />
          <Fact label="Data sent" value={formatBytes(latest.network.tx)} color={OUT_COLOR} />
          <Fact label="Received/sec" value={rate(latest.network.rxRate)} />
          <Fact label="Sent/sec" value={rate(latest.network.txRate)} />
        </dl>
        <div className={styles.graph}>
          <Chart
            label="Network traffic"
            length={HISTORY}
            series={[
              { label: 'In', color: IN_COLOR, values: history.map((s) => s.network.rxRate) },
              { label: 'Out', color: OUT_COLOR, values: history.map((s) => s.network.txRate) },
            ]}
          />
          <span>Data</span>
        </div>
      </div>
    );
  }

  const storage = disk?.storage;
  const share = storage && storage.quota > 0 ? storage.usage / storage.quota : 0;
  return (
    <div className={styles.footer}>
      <dl className={styles.facts}>
        <Fact label="Files in Linux" value={disk ? formatBytes(disk.files) : '…'} />
        <Fact
          label="Saved session"
          value={disk ? (disk.saved === null ? 'Not saved yet' : formatBytes(disk.saved)) : '…'}
        />
      </dl>
      <div className={styles.graph}>
        <div
          className={styles.storageBar}
          role="meter"
          aria-label="Browser storage used"
          aria-valuenow={Math.round(share * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${Math.max(share * 100, storage ? 0.5 : 0)}%` }} />
        </div>
        <span>
          {storage
            ? `${formatBytes(storage.usage)} of ${formatBytes(storage.quota)} browser storage used`
            : 'Browser storage information is not available'}
        </span>
      </div>
    </div>
  );
}

export default function MonitorApp(_props: AppProps) {
  const window = useWindow();
  const me = useSessionStore((s) => s.user);
  const stats = useSystemStats(2000);
  const history = useHistory(stats);
  const [tab, setTab] = useState<Tab>('cpu');
  const [sort, setSort] = useState<SortOrder>(DEFAULT_SORT.cpu);
  const [query, setQuery] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [inspecting, setInspecting] = useState<number | null>(null);

  const processes = useMemo(
    () => sortProcesses(filterProcesses(stats?.processes ?? [], query, onlyMine ? me : null), sort),
    [stats, query, onlyMine, me, sort],
  );
  const selectedProcess = stats?.processes.find((p) => p.pid === selected) ?? null;
  const hasSelection = selectedProcess !== null;
  const inspected = stats?.processes.find((p) => p.pid === inspecting) ?? null;
  const columns = COLUMNS[tab];

  useEffect(() => {
    const cpu = stats ? `${(100 - stats.cpu.idle).toFixed(0)}% CPU` : '';
    window.setTitle(cpu ? `System Monitor — ${cpu}` : 'System Monitor');
  }, [stats, window]);

  const switchTab = (next: Tab) => {
    setTab(next);
    setSort(DEFAULT_SORT[next]);
  };

  const stop = async (process: ProcessInfo, force: boolean) => {
    if (isProtected(process)) {
      await showDialog({
        title: `“${process.name}” can’t be stopped.`,
        message: 'It keeps Nimbus running.',
        windowId: window.id,
        buttons: [{ label: 'OK', value: null, role: 'default' }],
      });
      return;
    }
    const ok = await showDialog({
      title: `Are you sure you want to ${force ? 'force quit' : 'quit'} “${process.name}” (${process.pid})?`,
      message: force
        ? 'The process stops immediately and cannot save its work.'
        : 'The process is asked to stop and may save its work first.',
      windowId: window.id,
      buttons: [
        { label: 'Cancel', value: false, role: 'cancel' },
        { label: force ? 'Force Quit' : 'Quit', value: true, role: 'destructive' },
      ],
    });
    if (ok) machine.agent.signal(process.pid, force ? SIGNALS.SIGKILL : SIGNALS.SIGTERM);
  };

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'View',
        entries: [
          { label: 'CPU', checked: tab === 'cpu', onSelect: () => switchTab('cpu') },
          { label: 'Memory', checked: tab === 'memory', onSelect: () => switchTab('memory') },
          { label: 'Network', checked: tab === 'network', onSelect: () => switchTab('network') },
          { label: 'Disk', checked: tab === 'disk', onSelect: () => switchTab('disk') },
          { type: 'separator' },
          { label: 'My Processes Only', checked: onlyMine, onSelect: () => setOnlyMine((v) => !v) },
        ],
      },
      {
        label: 'Process',
        entries: [
          {
            label: 'Inspect',
            shortcut: '⌥I',
            disabled: !selectedProcess,
            onSelect: () => setInspecting(selected),
          },
          {
            label: 'Quit Process…',
            disabled: !selectedProcess,
            onSelect: () => selectedProcess && void stop(selectedProcess, false),
          },
          {
            label: 'Force Quit Process…',
            disabled: !selectedProcess,
            onSelect: () => selectedProcess && void stop(selectedProcess, true),
          },
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab, onlyMine, selected, hasSelection],
  );
  useAppMenus(window.id, menus);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const index = processes.findIndex((p) => p.pid === selected);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next =
        processes[
          Math.max(0, Math.min(processes.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))
        ];
      if (next) setSelected(next.pid);
    } else if (event.key === 'Enter' && selected !== null) {
      setInspecting(selected);
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedProcess) {
      void stop(selectedProcess, event.shiftKey);
    } else if (event.altKey && event.code === 'KeyI' && selected !== null) {
      event.preventDefault();
      setInspecting(selected);
    }
  };

  return (
    <div className={styles.monitor}>
      <div
        className={styles.toolbar}
        onPointerDown={(event) => {
          if (!(event.target as HTMLElement).closest('button, input')) window.startDrag(event);
        }}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest('button, input')) window.toggleMaximize();
        }}
      >
        <div>
          <div className={styles.title}>System Monitor</div>
          <div className={styles.subtitle}>
            {onlyMine ? 'My Processes' : 'All Processes'} · {processes.length}
          </div>
        </div>
        <div className={styles.tools}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Stop process"
            title="Quit the selected process"
            disabled={!selectedProcess}
            onClick={() => selectedProcess && void stop(selectedProcess, false)}
          >
            <X size={16} />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Inspect process"
            disabled={!selectedProcess}
            onClick={() => setInspecting(selected)}
          >
            <Info size={16} />
          </button>
          <div className={styles.segments} role="group" aria-label="Resource">
            {(['cpu', 'memory', 'network', 'disk'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => switchTab(t)}>
                {TAB_LABELS[t]}
              </button>
            ))}
          </div>
          <label className={styles.search}>
            <Search size={12} />
            <input
              type="search"
              placeholder="Search"
              aria-label="Search processes"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
      </div>

      <div className={styles.tableWrap} tabIndex={0} onKeyDown={onKeyDown}>
        {stats ? (
          <table className={styles.table}>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    data-numeric={column.numeric || undefined}
                    aria-sort={
                      sort.key === column.key
                        ? sort.direction === 1
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                    onClick={() =>
                      setSort((s) => ({
                        key: column.key,
                        direction:
                          s.key === column.key
                            ? s.direction === 1
                              ? -1
                              : 1
                            : column.numeric
                              ? -1
                              : 1,
                      }))
                    }
                  >
                    {column.label}
                    {sort.key === column.key && (sort.direction === 1 ? ' ▲' : ' ▼')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {processes.map((process) => (
                <tr
                  key={process.pid}
                  aria-selected={process.pid === selected}
                  onClick={() => setSelected(process.pid)}
                  onDoubleClick={() => setInspecting(process.pid)}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      data-numeric={column.numeric || undefined}
                      title={column.key === 'name' ? process.cmd : undefined}
                    >
                      {column.key === 'name' ? (
                        <span className={styles.processName}>
                          <span className={styles.stateDot} data-state={process.state} />
                          {process.name}
                        </span>
                      ) : (
                        column.render(process)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className={styles.empty}>Collecting statistics…</div>
        )}
      </div>

      <Footer tab={tab} history={history} />

      <AnimatePresence>
        {inspected && (
          <motion.div
            className={styles.inspectorBackdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspecting(null)}
          >
            <motion.div
              className={styles.inspector}
              role="dialog"
              aria-label={`${inspected.name} (${inspected.pid})`}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(event) => event.stopPropagation()}
            >
              <h2>
                {inspected.name} <span>({inspected.pid})</span>
              </h2>
              <dl>
                <dt>Command</dt>
                <dd>{inspected.cmd || inspected.name}</dd>
                <dt>Parent</dt>
                <dd>
                  {stats?.processes.find((p) => p.pid === inspected.ppid)?.name ?? '—'} (
                  {inspected.ppid})
                </dd>
                <dt>User</dt>
                <dd>{inspected.user}</dd>
                <dt>State</dt>
                <dd>{describeState(inspected.state)}</dd>
                <dt>% CPU</dt>
                <dd>{inspected.cpuPercent.toFixed(1)}</dd>
                <dt>CPU Time</dt>
                <dd>{formatCpuTime(inspected.cpuTime)}</dd>
                <dt>Memory</dt>
                <dd>{formatBytes(inspected.rss)}</dd>
                <dt>Virtual Memory</dt>
                <dd>{formatBytes(inspected.vsize)}</dd>
                <dt>Threads</dt>
                <dd>{inspected.threads}</dd>
                <dt>Priority</dt>
                <dd>nice {inspected.nice}</dd>
              </dl>
              <div className={styles.inspectorButtons}>
                <button type="button" onClick={() => void stop(inspected, false)}>
                  Quit
                </button>
                <button type="button" onClick={() => setInspecting(null)}>
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
