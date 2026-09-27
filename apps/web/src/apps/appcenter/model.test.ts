import { describe, expect, it } from 'vitest';

import type { PackageInfo } from '@/system/packages';

import { isBrowsable, listingFor, recentlyUpdated, searchPackages } from './model';

function pkg(name: string, patch: Partial<PackageInfo> = {}): PackageInfo {
  return {
    name,
    version: '1.0-r0',
    arch: 'x86',
    size: 1,
    installedSize: 1,
    description: '',
    url: '',
    license: '',
    origin: name,
    maintainer: '',
    buildTime: 0,
    depends: [],
    provides: [],
    repository: '',
    files: 0,
    commands: [],
    apps: [],
    ...patch,
  };
}

const available = {
  htop: pkg('htop', { description: 'Interactive process viewer', buildTime: 5 }),
  'htop-doc': pkg('htop-doc', { buildTime: 9 }),
  nodejs: pkg('nodejs', { description: 'JavaScript runtime', buildTime: 3 }),
  'nimbus-hello': pkg('nimbus-hello', { description: 'prints a greeting', buildTime: 7 }),
  libfoo: pkg('libfoo', { buildTime: 10 }),
};

describe('listingFor', () => {
  it('prefers curated names and commands', () => {
    const listing = listingFor('nodejs', {
      available,
      installed: { nodejs: pkg('nodejs', { commands: ['node', 'npx'] }) },
      world: ['nodejs'],
    });
    expect(listing).toMatchObject({ title: 'Node.js', command: 'node', explicit: true });
    expect(listing.category?.id).toBe('developer');
  });

  it('falls back to package data and installed programs', () => {
    const listing = listingFor('nimbus-hello', {
      available,
      installed: { 'nimbus-hello': pkg('nimbus-hello', { commands: ['nimbus-hello'] }) },
      world: [],
    });
    expect(listing).toMatchObject({
      title: 'nimbus-hello',
      summary: 'Prints a greeting',
      command: 'nimbus-hello',
      explicit: false,
      category: null,
    });
  });

  it('protects the base system', () => {
    const listing = listingFor('busybox', {
      available: {},
      installed: { busybox: pkg('busybox', { commands: ['busybox', 'sh'] }) },
      world: ['busybox'],
    });
    expect(listing).toMatchObject({ system: true, command: null });
  });

  it('has no command until installed', () => {
    const listing = listingFor('htop', { available, installed: {}, world: [] });
    expect(listing.command).toBeNull();
    expect(listing.apps).toEqual([]);
  });

  it('offers desktop apps before programs', () => {
    const listing = listingFor('gnome-mines', {
      available: {},
      installed: {
        'gnome-mines': pkg('gnome-mines', { apps: ['org.gnome.Mines'], commands: ['gnome-mines'] }),
      },
      world: ['gnome-mines'],
    });
    expect(listing.apps).toEqual(['linux:org.gnome.Mines', 'linux:gnome-mines']);
  });
});

describe('searchPackages', () => {
  it('ranks names above descriptions and hides subpackages lower', () => {
    expect(searchPackages('htop', available)).toEqual(['htop', 'htop-doc']);
    expect(searchPackages('javascript', available)).toEqual(['nodejs']);
    expect(searchPackages('node', available)[0]).toBe('nodejs');
    expect(searchPackages('   ', available)).toEqual([]);
  });
});

describe('browsing', () => {
  it('skips subpackages and libraries', () => {
    expect(isBrowsable('htop')).toBe(true);
    expect(isBrowsable('htop-doc')).toBe(false);
    expect(isBrowsable('libfoo')).toBe(false);
    expect(recentlyUpdated(available, 2)).toEqual(['nimbus-hello', 'htop']);
  });
});
