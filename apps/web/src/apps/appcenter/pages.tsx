import { Download, PackageSearch, RefreshCw, WifiOff } from 'lucide-react';
import { useMemo, useState } from 'react';

import { formatBytes } from '@/lib/format';
import { upgradable, usePackagesStore } from '@/stores/packages';

import { CATALOG, CATEGORIES, categoryById, FEATURED, type CategoryId } from './catalog';
import styles from './AppCenter.module.css';
import { ActionButton, PackageCard, PackageIcon, ProgressBar } from './components';
import { listingFor, recentlyUpdated, searchPackages, type PackageLists } from './model';
import type { Navigate } from './routes';

interface PageProps {
  lists: PackageLists;
  navigate: Navigate;
}

function PackageGrid({ names, lists, navigate }: PageProps & { names: string[] }) {
  return (
    <div className={styles.grid}>
      {names.map((name) => (
        <PackageCard
          key={name}
          listing={listingFor(name, lists)}
          onOpen={() => navigate({ page: 'package', name })}
        />
      ))}
    </div>
  );
}

function Section({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Shown instead of a page while there is nothing to browse: the package
 * list is loading, being downloaded, or could not be fetched.
 */
export function CatalogState() {
  const status = usePackagesStore((s) => s.status);
  const error = usePackagesStore((s) => s.error);
  const refresh = usePackagesStore((s) => s.refresh);
  const job = usePackagesStore((s) =>
    s.jobs.find((j) => j.kind === 'refresh' && (j.state === 'running' || j.state === 'queued')),
  );

  if (status === 'loading' || job) {
    return (
      <div className={styles.empty}>
        <PackageSearch size={40} strokeWidth={1.4} />
        <h2>{job ? 'Downloading the package list…' : 'Loading packages…'}</h2>
        <ProgressBar value={null} />
      </div>
    );
  }
  return (
    <div className={styles.empty}>
      <WifiOff size={40} strokeWidth={1.4} />
      <h2>No packages to show</h2>
      <p>
        {error ??
          'The package list has not been downloaded yet. App Center needs the network to fetch it.'}
      </p>
      <button type="button" className={styles.action} data-kind="primary" onClick={refresh}>
        Try Again
      </button>
    </div>
  );
}

export function DiscoverPage({ lists, navigate }: PageProps) {
  const featured = useMemo(
    () => FEATURED.filter((name) => name in lists.available),
    [lists.available],
  );
  const popular = useMemo(
    () => CATALOG.filter((item) => item.name in lists.available).map((item) => item.name),
    [lists.available],
  );
  const recent = useMemo(() => recentlyUpdated(lists.available, 9), [lists.available]);
  const count = Object.keys(lists.available).length;

  return (
    <>
      <div className={styles.hero}>
        <h1>Discover</h1>
        <p>
          {count.toLocaleString()} open-source packages from Alpine Linux, installed into your
          system in seconds. Desktop apps open in windows of their own, and command-line tools run
          in Terminal.
        </p>
        <Download className={styles.heroArt} size={150} strokeWidth={1.2} aria-hidden />
      </div>
      {featured.length > 0 && (
        <Section title="Featured Apps" subtitle="Desktop apps that open in windows of their own">
          <PackageGrid names={featured} lists={lists} navigate={navigate} />
        </Section>
      )}
      {popular.length > 0 && (
        <Section title="Popular" subtitle="Hand-picked tools worth trying">
          <PackageGrid names={popular.slice(0, 12)} lists={lists} navigate={navigate} />
        </Section>
      )}
      <Section title="Recently Updated" subtitle="Fresh builds in the repositories">
        <PackageGrid names={recent} lists={lists} navigate={navigate} />
      </Section>
      <Section title="Categories">
        <div className={styles.categories}>
          {CATEGORIES.map((category) => {
            const Icon = category.icon;
            return (
              <button
                key={category.id}
                type="button"
                className={styles.categoryTile}
                style={{
                  background: `linear-gradient(145deg, hsl(${category.hue} 72% 58%), hsl(${category.hue + 30} 68% 42%))`,
                }}
                onClick={() => navigate({ page: 'category', id: category.id })}
              >
                <Icon size={22} />
                <div>
                  <strong>{category.title}</strong>
                  <br />
                  <span>{category.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      </Section>
    </>
  );
}

export function CategoryPage({ id, lists, navigate }: PageProps & { id: CategoryId }) {
  const category = categoryById(id);
  const names = CATALOG.filter((item) => item.category === id && item.name in lists.available).map(
    (item) => item.name,
  );
  return (
    <Section title={category?.title ?? 'Category'} subtitle={category?.description}>
      {names.length ? (
        <PackageGrid names={names} lists={lists} navigate={navigate} />
      ) : (
        <div className={styles.empty}>
          <p>None of these packages are available from the configured repositories.</p>
        </div>
      )}
    </Section>
  );
}

export function SearchPage({ query, lists, navigate }: PageProps & { query: string }) {
  const names = useMemo(() => searchPackages(query, lists.available), [query, lists.available]);
  if (!names.length) {
    return (
      <div className={styles.empty}>
        <PackageSearch size={40} strokeWidth={1.4} />
        <h2>No results for “{query}”</h2>
        <p>Try a different name, or a word from what the tool does.</p>
      </div>
    );
  }
  return (
    <Section title={`Results for “${query}”`} subtitle={`${names.length} packages`}>
      <PackageGrid names={names} lists={lists} navigate={navigate} />
    </Section>
  );
}

function PackageRow({
  name,
  lists,
  navigate,
  meta,
}: PageProps & { name: string; meta: React.ReactNode }) {
  const listing = listingFor(name, lists);
  return (
    <div
      className={styles.row}
      role="button"
      tabIndex={0}
      onClick={() => navigate({ page: 'package', name })}
      onKeyDown={(event) => {
        if (event.key === 'Enter') navigate({ page: 'package', name });
      }}
    >
      <PackageIcon name={name} icon={listing.icon} hue={listing.category?.hue} size={32} />
      <div className={styles.cardText}>
        <div className={styles.cardTitle}>{listing.title}</div>
        <div className={styles.cardSummary}>{listing.summary}</div>
      </div>
      <span className={styles.rowMeta}>{meta}</span>
      <ActionButton listing={listing} />
    </div>
  );
}

export function InstalledPage({ lists, navigate }: PageProps) {
  const [all, setAll] = useState(false);
  const names = Object.keys(lists.installed)
    .filter((name) => all || lists.world.includes(name))
    .sort();
  const total = names.reduce((sum, name) => sum + (lists.installed[name]?.installedSize ?? 0), 0);
  return (
    <Section
      title="Installed"
      subtitle={`${names.length} packages · ${formatBytes(total)}`}
      action={
        <button type="button" className={styles.link} onClick={() => setAll((v) => !v)}>
          {all ? 'Hide Dependencies' : 'Show Dependencies'}
        </button>
      }
    >
      <div className={styles.list}>
        {names.map((name) => (
          <PackageRow
            key={name}
            name={name}
            lists={lists}
            navigate={navigate}
            meta={lists.installed[name]?.version}
          />
        ))}
      </div>
    </Section>
  );
}

export function UpdatesPage({ lists, navigate }: PageProps) {
  const updates = upgradable(lists);
  const refreshedAt = usePackagesStore((s) => s.refreshedAt);
  const refresh = usePackagesStore((s) => s.refresh);
  const upgradeAll = usePackagesStore((s) => s.upgradeAll);
  const checking = usePackagesStore((s) =>
    s.jobs.some((j) => j.kind === 'refresh' && (j.state === 'running' || j.state === 'queued')),
  );
  const checked = refreshedAt
    ? `Checked ${new Date(refreshedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : 'Not checked yet';

  return (
    <Section
      title="Updates"
      subtitle={checking ? 'Checking…' : checked}
      action={
        <div className={styles.detailActions}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Check for Updates"
            disabled={checking}
            onClick={refresh}
          >
            <RefreshCw size={15} />
          </button>
          {updates.length > 0 && (
            <button
              type="button"
              className={styles.action}
              data-kind="primary"
              onClick={upgradeAll}
            >
              Update All
            </button>
          )}
        </div>
      }
    >
      {updates.length ? (
        <div className={styles.list}>
          {updates.map((pkg) => (
            <PackageRow
              key={pkg.name}
              name={pkg.name}
              lists={lists}
              navigate={navigate}
              meta={`${pkg.version} → ${lists.available[pkg.name]?.version ?? ''}`}
            />
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <h2>Everything is up to date</h2>
          <p>Installed packages match the newest versions in the repositories.</p>
        </div>
      )}
    </Section>
  );
}
