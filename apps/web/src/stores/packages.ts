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
  discardDownload,
  downloadPackages,
  installDownloaded,
  readAvailable,
  readInstalled,
  runApk,
  type ApkLine,
  type ApkResult,
  type PackageInfo,
} from '@/system/packages';

import { notify } from './notifications';

export type JobKind = 'install' | 'remove' | 'upgrade' | 'refresh';

export interface PackageJob {
  id: number;
  kind: JobKind;
  names: string[];
  state: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  /** An install downloads, which can be stopped, then installs. */
  phase: 'download' | 'install' | null;
  /** Stop was asked for while it downloaded; it ends as soon as apk does. */
  cancelling: boolean;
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
  /** Drops a queued job, or stops an install that is downloading. */
  cancel: (id: number) => void;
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
        (job.state === 'queued' || (job.state === 'running' && !job.cancelling)) &&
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
      phase: null,
      cancelling: false,
    };
    set((state) => ({
      jobs: [...state.jobs.filter((j) => j.state !== 'done' && j.state !== 'cancelled'), job],
    }));
    void pump();
  };

  /** Stops the download of each running install, by job id. */
  const stoppers = new Map<number, AbortController>();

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

    // An install's download fills most of its progress, then installing
    // the rest.
    let span: [start: number, share: number] = [0, 1];
    const onLine = (line: ApkLine) => {
      if (line.kind === 'progress' && line.total > 0) {
        // Downloads report bytes; that is the smoothest measure.
        updateJob(job.id, { progress: span[0] + span[1] * (line.done / line.total) });
      } else if (line.kind === 'step') {
        updateJob(job.id, {
          message: `${line.action} ${line.name}`,
          // Removals download nothing, so progress follows the steps.
          ...(job.kind === 'remove' ? { progress: line.index / line.total } : {}),
        });
      }
    };

    const install = async (): Promise<ApkResult | null> => {
      const stopper = new AbortController();
      stoppers.set(job.id, stopper);
      span = [0, 0.8];
      updateJob(job.id, { phase: 'download', message: 'Downloading…' });
      const fetched = await downloadPackages(job.names, onLine, stopper.signal).finally(() =>
        stoppers.delete(job.id),
      );
      if (stopper.signal.aborted) {
        await discardDownload().catch(() => undefined);
        updateJob(job.id, {
          state: 'cancelled',
          phase: null,
          cancelling: false,
          progress: null,
          message: 'Cancelled',
        });
        return null;
      }
      if (!fetched.ok) {
        await discardDownload().catch(() => undefined);
        return fetched;
      }
      span = [0.8, 0.2];
      updateJob(job.id, { phase: 'install', message: `${doing}…`, progress: 0.8 });
      return installDownloaded(job.names, onLine);
    };

    const command = job.kind === 'remove' ? 'del' : job.kind === 'upgrade' ? 'upgrade' : 'update';
    try {
      const result =
        job.kind === 'install' ? await install() : await runApk(command, job.names, onLine);
      if (!result) return;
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
        phase: null,
        progress: 1,
        message: partial ? 'Some repositories could not be reached' : done,
      });
      set({ error: partial ? explainApkError(result.error ?? '') : null });
      if (job.kind !== 'refresh') notify({ appId: 'appcenter', title: `${done} ${label}`.trim() });
    } catch (error) {
      const message = explainApkError(error instanceof Error ? error.message : String(error));
      updateJob(job.id, { state: 'failed', phase: null, message: 'Failed', error: message });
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
    cancel(id) {
      const job = get().jobs.find((j) => j.id === id);
      if (job?.state === 'queued') {
        updateJob(id, { state: 'cancelled', message: 'Cancelled' });
      } else if (job?.phase === 'download' && !job.cancelling) {
        updateJob(id, { cancelling: true, message: 'Stopping…' });
        stoppers.get(id)?.abort();
      }
    },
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
