/** Turns raw package data into what App Center shows. */
import type { LucideIcon } from 'lucide-react';

import { fuzzyScore } from '@/lib/fuzzy';
import type { PackageInfo } from '@/system/packages';

import { catalogEntry, categoryById, type Category } from './catalog';

export interface Listing {
  name: string;
  title: string;
  summary: string;
  category: Category | null;
  icon: LucideIcon | null;
  available: PackageInfo | null;
  installed: PackageInfo | null;
  /** Installed because the user asked for it, not as a dependency. */
  explicit: boolean;
  /**
   * Linux apps that may open it in a window of its own, best first: its
   * desktop entries, then its programs (for classic X programs, which have
   * none). Only those Nimbus knows about can be launched.
   */
  apps: string[];
  /** What to run in Terminal to open it. */
  command: string | null;
  /** Part of the base system; removing it would break Nimbus. */
  system: boolean;
}

/** The base system: apk, the shell and what they need. Never removed from here. */
export const SYSTEM_PACKAGES = new Set([
  'alpine-baselayout',
  'alpine-baselayout-data',
  'alpine-keys',
  'alpine-release',
  'apk-tools',
  'busybox',
  'busybox-binsh',
  'ca-certificates',
  'ca-certificates-bundle',
  'libc-utils',
  'libcrypto3',
  'libssl3',
  'musl',
  'musl-utils',
  'scanelf',
  'ssl_client',
  'zlib',
]);

export interface PackageLists {
  available: Record<string, PackageInfo>;
  installed: Record<string, PackageInfo>;
  world: string[];
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function listingFor(name: string, lists: PackageLists): Listing {
  const curated = catalogEntry(name);
  const available = lists.available[name] ?? null;
  const installed = lists.installed[name] ?? null;
  const commands = installed?.commands ?? [];
  const system = SYSTEM_PACKAGES.has(name);
  const apps = [...(installed?.apps ?? []), ...commands].map((id) => `linux:${id}`);
  const command =
    curated?.command ?? (commands.includes(name) ? name : (commands[0] ?? (curated ? name : null)));
  return {
    name,
    title: curated?.title ?? name,
    summary: curated?.summary ?? capitalise(available?.description ?? installed?.description ?? ''),
    category: curated ? (categoryById(curated.category) ?? null) : null,
    icon: curated?.icon ?? null,
    available,
    installed,
    explicit: lists.world.includes(name),
    apps: installed && !system ? apps : [],
    command: installed && !system ? command : null,
    system,
  };
}

/** Split-off parts of packages (headers, docs, translations…), not worth browsing. */
const SUBPACKAGE =
  /-(dev|doc|lang|libs|static|openrc|dbg|pyc|bash-completion|zsh-completion|fish-completion|vim|nano|tests?)$/;

export function isBrowsable(name: string): boolean {
  return !SUBPACKAGE.test(name) && !name.startsWith('lib') && !name.startsWith('py3-');
}

/** Package names matching a query, best first. */
export function searchPackages(
  query: string,
  available: Record<string, PackageInfo>,
  limit = 80,
): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored: [string, number][] = [];
  for (const pkg of Object.values(available)) {
    const curated = catalogEntry(pkg.name);
    let score = Math.max(fuzzyScore(q, pkg.name), curated ? fuzzyScore(q, curated.title) : 0);
    // Only words in the description count, not scattered letters.
    if (score < 300 && pkg.description.toLowerCase().includes(q)) score = Math.max(score, 250);
    if (score <= 0) continue;
    if (curated) score += 100;
    if (!isBrowsable(pkg.name)) score -= 200;
    scored.push([pkg.name, score]);
  }
  scored.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return scored.slice(0, limit).map(([name]) => name);
}

/** The most recently built packages, for the Discover page. */
export function recentlyUpdated(available: Record<string, PackageInfo>, count: number): string[] {
  return Object.values(available)
    .filter((pkg) => isBrowsable(pkg.name))
    .sort((a, b) => b.buildTime - a.buildTime || a.name.localeCompare(b.name))
    .slice(0, count)
    .map((pkg) => pkg.name);
}
