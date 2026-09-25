import type { LucideIcon } from 'lucide-react';

import { usePackagesStore } from '@/stores/packages';
import { launchApp } from '@/system/launch';

import styles from './AppCenter.module.css';
import type { Listing } from './model';
import { useJobFor } from './useJobFor';

function hashHue(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

/** Artwork for a package: its curated icon, or its initials, on a colour of its own. */
export function PackageIcon({
  name,
  icon: Icon,
  hue,
  size,
}: {
  name: string;
  icon: LucideIcon | null;
  hue?: number;
  size: number;
}) {
  // Curated packages share their category's colour, varied a little.
  const base = hue === undefined ? hashHue(name) : hue + (hashHue(name) % 40) - 20;
  const initials = name
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <div
      className={styles.packageIcon}
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.24,
        background: `linear-gradient(145deg, hsl(${base} 78% 62%), hsl(${base + 28} 72% 44%))`,
      }}
    >
      {Icon ? (
        <Icon size={size * 0.52} strokeWidth={1.9} />
      ) : (
        <span style={{ fontSize: size * 0.4 }}>{initials}</span>
      )}
    </div>
  );
}

export function ProgressBar({ value }: { value: number | null }) {
  return (
    <div
      className={styles.bar}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value === null ? undefined : Math.round(value * 100)}
      data-indeterminate={value === null || undefined}
    >
      <span style={value === null ? undefined : { width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

/** Get / Open / progress, depending on the package's state. */
export function ActionButton({
  listing,
  primary = false,
}: {
  listing: Listing;
  primary?: boolean;
}) {
  const job = useJobFor(listing.name, listing.installed !== null);
  const install = usePackagesStore((s) => s.install);

  if (job) {
    return (
      <div
        className={styles.progress}
        data-kind={primary ? 'primary' : undefined}
        aria-live="polite"
      >
        {job.state === 'queued' ? <span>Waiting…</span> : <ProgressBar value={job.progress} />}
      </div>
    );
  }
  if (listing.installed) {
    const command = listing.command;
    return (
      <button
        type="button"
        className={styles.action}
        data-kind={primary ? 'primary' : undefined}
        disabled={!command}
        title={command ? `Run ${command} in Terminal` : 'Installed'}
        onClick={(event) => {
          event.stopPropagation();
          if (command) launchApp('terminal', { command });
        }}
      >
        {command ? 'Open' : 'Installed'}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={styles.action}
      data-kind={primary ? 'primary' : undefined}
      disabled={!listing.available}
      aria-label={`Get ${listing.title}`}
      onClick={(event) => {
        event.stopPropagation();
        install(listing.name);
      }}
    >
      Get
    </button>
  );
}

export function PackageCard({ listing, onOpen }: { listing: Listing; onOpen: () => void }) {
  return (
    <div
      className={styles.card}
      role="button"
      tabIndex={0}
      aria-label={listing.title}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onOpen();
      }}
    >
      <PackageIcon name={listing.name} icon={listing.icon} hue={listing.category?.hue} size={44} />
      <div className={styles.cardText}>
        <div className={styles.cardTitle}>{listing.title}</div>
        <div className={styles.cardSummary}>{listing.summary}</div>
      </div>
      <ActionButton listing={listing} />
    </div>
  );
}
