import { ExternalLink } from 'lucide-react';

import { formatBytes } from '@/lib/format';
import { usePackagesStore } from '@/stores/packages';
import { launchApp } from '@/system/launch';
import { openLinkInApp } from '@/system/open';

import styles from './AppCenter.module.css';
import { ActionButton, PackageIcon } from './components';
import { listingFor, type PackageLists } from './model';
import type { Navigate } from './routes';

export function PackageDetail({
  name,
  lists,
  navigate,
}: {
  name: string;
  lists: PackageLists;
  navigate: Navigate;
}) {
  const listing = listingFor(name, lists);
  const remove = usePackagesStore((s) => s.remove);
  const failure = usePackagesStore((s) =>
    s.jobs.findLast((job) => job.names.includes(name) && job.state !== 'queued'),
  );
  const pkg = listing.available ?? listing.installed;

  if (!pkg) {
    return (
      <div className={styles.empty}>
        <h2>{name}</h2>
        <p>This package is not in the configured repositories.</p>
      </div>
    );
  }

  const facts: [string, React.ReactNode][] = [
    ['Version', listing.installed?.version ?? pkg.version],
    ...(listing.installed &&
    listing.available &&
    listing.available.version !== listing.installed.version
      ? ([['Available', listing.available.version]] as [string, string][])
      : []),
    ['Download', formatBytes(listing.available?.size ?? 0)],
    ['Installed Size', formatBytes(pkg.installedSize)],
    ['License', pkg.license || 'Unknown'],
    ['Category', listing.category?.title ?? 'Other'],
  ];
  if (pkg.buildTime) facts.push(['Built', new Date(pkg.buildTime * 1000).toLocaleDateString()]);
  if (pkg.repository) facts.push(['Repository', pkg.repository.split(' ')[0]]);

  return (
    <>
      <div className={styles.detailHeader}>
        <PackageIcon name={name} icon={listing.icon} hue={listing.category?.hue} size={96} />
        <div>
          <h1>{listing.title}</h1>
          <p>
            {listing.summary}
            {listing.title !== name && (
              <>
                {' · '}
                <code>{name}</code>
              </>
            )}
          </p>
          <div className={styles.detailActions}>
            <ActionButton listing={listing} primary />
            {listing.installed && listing.explicit && !listing.system && (
              <button type="button" className={styles.action} onClick={() => remove(name)}>
                Remove
              </button>
            )}
            {listing.installed && listing.system && (
              <span className={styles.rowMeta}>Part of Nimbus</span>
            )}
            {listing.installed && !listing.explicit && !listing.system && (
              <span className={styles.rowMeta}>Installed as a dependency</span>
            )}
          </div>
        </div>
      </div>

      {failure?.state === 'failed' && failure.error && (
        <div className={styles.error} role="alert">
          {failure.error}
        </div>
      )}

      <dl className={styles.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {pkg.description && pkg.description !== listing.summary && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>About</h2>
          </div>
          <p>{pkg.description}</p>
        </section>
      )}

      {listing.installed && listing.installed.commands.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Programs</h2>
          </div>
          <div className={styles.chips}>
            {listing.installed.commands.map((command) => (
              <button
                key={command}
                type="button"
                className={styles.chip}
                title={`Run ${command} in Terminal`}
                onClick={() => launchApp('terminal', { command })}
              >
                {command}
              </button>
            ))}
          </div>
        </section>
      )}

      {pkg.depends.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2>Requires</h2>
          </div>
          <div className={styles.chips}>
            {pkg.depends.map((dependency) => (
              <button
                key={dependency}
                type="button"
                className={styles.chip}
                onClick={() => navigate({ page: 'package', name: dependency })}
              >
                {dependency}
              </button>
            ))}
          </div>
        </section>
      )}

      {pkg.url && (
        <section className={styles.section}>
          <a
            className={styles.link}
            href={pkg.url}
            target="_blank"
            rel="noreferrer noopener"
            onClick={openLinkInApp}
          >
            Project website <ExternalLink size={11} />
          </a>
        </section>
      )}
    </>
  );
}
