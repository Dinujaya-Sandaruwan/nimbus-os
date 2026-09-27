/**
 * What App Center knows about packages, and the queue of apk operations it
 * runs one at a time (apk holds a lock while it works).
 */
import { create } from 'zustand';

import { fsEvents } from '@/system/fs';
import { compareVersions } from '@/system/packages/apkindex';
import { explainApkError } from '@/system/packages/apk-output';
import {
  addSoftwareGl,
  readAvailable,
  readInstalled,
  runApk,
  type ApkLine,
  type PackageInfo,
} from '@/system/packages';

import { notify } from './notifications';

export type JobKind = 'install' | 'remove' | 'upgrade' | 'refresh';

export interface PackageJob {
  id: number;
  kind: JobKind;
  names: string[];
  state: 'queued' | 'running' | 'done' | 'failed';
  /** 0–1 when known. */
  progress: number | null;
  message: string;
  error: string | null;
}

interface PackagesState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  /** Newest available version of each package, by name. */
  available: Record<string, PackageInfo>;
  installed: Record<string, PackageInfo>;
  /** Packages the user asked for (the rest are dependencies). */
  world: string[];
  jobs: PackageJob[];
  refreshedAt: number | null;

  load: () => Promise<void>;
  refresh: () => void;
  install: (name: string) => void;
  remove: (name: string) => void;
  upgradeAll: () => void;
}

let nextJobId = 1;

function newest(packages: PackageInfo[]): Record<string, PackageInfo> {
  const result: Record<string, PackageInfo> = {};
  for (const pkg of packages) {
    const existing = result[pkg.name];
    if (!existing || compareVersions(pkg.version, existing.version) > 0) result[pkg.name] = pkg;
  }
  return result;
}

/** Progress, success and failure wording for each kind of job. */
const VERBS: Record<JobKind, [doing: string, done: string, failed: string]> = {
  install: ['Installing', 'Installed', 'Couldn’t install'],
  remove: ['Removing', 'Removed', 'Couldn’t remove'],
  upgrade: ['Updating', 'Updated', 'Couldn’t update'],
  refresh: ['Checking for updates', 'Package list updated', 'Couldn’t check for updates'],
};

export const usePackagesStore = create<PackagesState>()((set, get) => {
  const updateJob = (id: number, patch: Partial<PackageJob>) => {
    set((state) => ({
      jobs: state.jobs.map((job) => (job.id === id ? { ...job, ...patch } : job)),
    }));
  };

  const loadInstalled = async () => {
    const { packages, world } = await readInstalled();
    set({ installed: Object.fromEntries(packages.map((p) => [p.name, p])), world });
  };

  const loadAvailable = async () => {
    set({ available: newest(await readAvailable()) });
  };

  const enqueue = (kind: JobKind, names: string[]) => {
    const running = get().jobs.some(
      (job) =>
        (job.state === 'queued' || job.state === 'running') &&
        job.kind === kind &&
        job.names.join() === names.join(),
    );
    if (running) return;
    const job: PackageJob = {
      id: nextJobId++,
      kind,
      names,
      state: 'queued',
      progress: null,
      message: 'Waiting…',
      error: null,
    };
    set((state) => ({ jobs: [...state.jobs.filter((j) => j.state !== 'done'), job] }));
    void pump();
  };

  let pumping = false;
  const pump = async () => {
    if (pumping) return;
    pumping = true;
    try {
      for (;;) {
        const job = get().jobs.find((j) => j.state === 'queued');
        if (!job) break;
        await run(job);
      }
    } finally {
      pumping = false;
    }
  };

  const run = async (job: PackageJob) => {
    const [doing, done, failed] = VERBS[job.kind];
    const label =
      job.names.length === 1
        ? (job.names[0] ?? '')
        : job.names.length
          ? `${job.names.length} packages`
          : '';
    updateJob(job.id, { state: 'running', message: `${doing}…`, progress: null });

    const onLine = (line: ApkLine) => {
      if (line.kind === 'progress' && line.total > 0) {
        // Downloads report bytes; that is the smoothest measure.
        updateJob(job.id, { progress: line.done / line.total });
      } else if (line.kind === 'step') {
        updateJob(job.id, {
          message: `${line.action} ${line.name}`,
          // Removals download nothing, so progress follows the steps.
          ...(job.kind === 'remove' ? { progress: line.index / line.total } : {}),
        });
      }
    };

    const command =
      job.kind === 'install'
        ? 'add'
        : job.kind === 'remove'
          ? 'del'
          : job.kind === 'upgrade'
            ? 'upgrade'
            : 'update';
    try {
      const result = await runApk(command, job.names, onLine);
      if (job.kind !== 'refresh') await addSoftwareGl().catch(() => undefined);
      if (job.kind === 'refresh' || job.kind === 'upgrade') {
        await loadAvailable().catch(() => undefined);
        set({ refreshedAt: Date.now() });
      }
      await loadInstalled().catch(() => undefined);
      // `apk update` fails if any repository is unreachable, but the others
      // still updated; a usable package list counts as success.
      const partial =
        !result.ok && job.kind === 'refresh' && Object.keys(get().available).length > 0;
      if (!result.ok && !partial) throw new Error(result.error ?? 'apk failed');
      updateJob(job.id, {
        state: 'done',
        progress: 1,
        message: partial ? 'Some repositories could not be reached' : done,
      });
      set({ error: partial ? explainApkError(result.error ?? '') : null });
      if (job.kind !== 'refresh') notify({ appId: 'appcenter', title: `${done} ${label}`.trim() });
    } catch (error) {
      const message = explainApkError(error instanceof Error ? error.message : String(error));
      updateJob(job.id, { state: 'failed', message: 'Failed', error: message });
      if (job.kind === 'refresh') set({ error: message });
      notify({ appId: 'appcenter', title: `${failed} ${label}`.trim(), body: message });
    }
  };

  return {
    status: 'idle',
    error: null,
    available: {},
    installed: {},
    world: [],
    jobs: [],
    refreshedAt: null,

    async load() {
      if (get().status === 'loading') return;
      set({ status: 'loading', error: null });
      try {
        await Promise.all([loadInstalled(), loadAvailable()]);
        set({ status: 'ready' });
        // A fresh system has no index yet: fetch one.
        if (Object.keys(get().available).length === 0) get().refresh();
      } catch (error) {
        set({ status: 'error', error: error instanceof Error ? error.message : String(error) });
      }
    },
    refresh: () => enqueue('refresh', []),
    install: (name) => enqueue('install', [name]),
    remove: (name) => enqueue('remove', [name]),
    upgradeAll: () => enqueue('upgrade', []),
  };
});

/** Packages with a newer version available. */
export function upgradable(state: Pick<PackagesState, 'installed' | 'available'>): PackageInfo[] {
  return Object.values(state.installed).filter((pkg) => {
    const candidate = state.available[pkg.name];
    return candidate && compareVersions(candidate.version, pkg.version) > 0;
  });
}

// Changes made from the Terminal show up too.
let reloadTimer: ReturnType<typeof setTimeout> | null = null;
fsEvents.on('change', (changes) => {
  if (usePackagesStore.getState().status !== 'ready') return;
  if (!changes.dirs.includes('/lib/apk/db')) return;
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    void readInstalled()
      .then(({ packages, world }) =>
        usePackagesStore.setState({
          installed: Object.fromEntries(packages.map((p) => [p.name, p])),
          world,
        }),
      )
      .catch(() => undefined);
  }, 500);
});
