import { usePackagesStore, type PackageJob } from '@/stores/packages';

/**
 * The job touching a package, if one is queued or running. Upgrades touch
 * every installed package.
 */
export function useJobFor(name: string, installed: boolean): PackageJob | undefined {
  return usePackagesStore((s) =>
    s.jobs.find(
      (job) =>
        (job.state === 'queued' || job.state === 'running') &&
        (job.names.includes(name) || (installed && job.kind === 'upgrade')),
    ),
  );
}
