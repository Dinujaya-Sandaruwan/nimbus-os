/**
 * Parser for apk's package database format, shared by repository indexes
 * (APKINDEX) and the installed database (/lib/apk/db/installed): records
 * separated by blank lines, one `X:value` field per line.
 */

export interface PackageInfo {
  name: string;
  version: string;
  arch: string;
  /** Download size in bytes. */
  size: number;
  installedSize: number;
  description: string;
  url: string;
  license: string;
  origin: string;
  maintainer: string;
  buildTime: number;
  /** Other packages this one needs, without version constraints. */
  depends: string[];
  /** Virtual names (commands, libraries) this package provides. */
  provides: string[];
  /** Repository description, when read from an index. */
  repository: string;
  /** Number of files, for installed packages. */
  files: number;
  /** Programs in bin/sbin folders, for installed packages. */
  commands: string[];
  /** Desktop entry ids (file names without .desktop), for installed packages. */
  apps: string[];
}

const BIN_DIRS = new Set(['bin', 'sbin', 'usr/bin', 'usr/sbin', 'usr/local/bin']);
const APP_DIR = 'usr/share/applications';

function emptyPackage(repository: string): PackageInfo {
  return {
    name: '',
    version: '',
    arch: '',
    size: 0,
    installedSize: 0,
    description: '',
    url: '',
    license: '',
    origin: '',
    maintainer: '',
    buildTime: 0,
    depends: [],
    provides: [],
    repository,
    files: 0,
    commands: [],
    apps: [],
  };
}

/**
 * Package names from a dependency list, e.g. "musl>=1.2 so:libz.so.1 !foo"
 * gives ["musl"]: shared-library, command and path dependencies are
 * satisfied by some package and conflicts are not requirements.
 */
export function packageDependencies(field: string): string[] {
  return field
    .split(/\s+/)
    .filter(
      (token) => token && !token.startsWith('!') && !token.startsWith('/') && !token.includes(':'),
    )
    .map((token) => token.split(/[<>=~]/)[0] ?? token)
    .filter(Boolean);
}

/**
 * Parses a database. A pseudo field `R:` at the start of a record with no
 * `P:` names the repository for the records that follow (our own marker;
 * in the installed database `R:` is a file name inside a package).
 */
export function parseApkDatabase(text: string, repository = ''): PackageInfo[] {
  const packages: PackageInfo[] = [];
  let current = emptyPackage(repository);
  let repo = repository;
  /** Folder of the file entries that follow, in the installed database. */
  let folder = '';

  const flush = () => {
    if (current.name) packages.push(current);
    current = emptyPackage(repo);
    folder = '';
  };

  for (const line of text.split('\n')) {
    if (line === '') {
      flush();
      continue;
    }
    const key = line[0];
    const value = line.slice(2);
    if (line[1] !== ':') continue;
    switch (key) {
      case 'P':
        current.name = value;
        break;
      case 'V':
        current.version = value;
        break;
      case 'A':
        current.arch = value;
        break;
      case 'S':
        current.size = Number(value) || 0;
        break;
      case 'I':
        current.installedSize = Number(value) || 0;
        break;
      case 'T':
        current.description = value;
        break;
      case 'U':
        current.url = value;
        break;
      case 'L':
        current.license = value;
        break;
      case 'o':
        current.origin = value;
        break;
      case 'm':
        current.maintainer = value;
        break;
      case 't':
        current.buildTime = Number(value) || 0;
        break;
      case 'D':
        current.depends = packageDependencies(value);
        break;
      case 'p':
        current.provides = value.split(/\s+/).filter(Boolean);
        break;
      case 'F':
        folder = value;
        break;
      case 'R':
        if (current.name) {
          current.files++;
          if (BIN_DIRS.has(folder)) current.commands.push(value);
          else if (folder === APP_DIR && value.endsWith('.desktop'))
            current.apps.push(value.slice(0, -'.desktop'.length));
        } else {
          repo = value;
          current.repository = value;
        }
        break;
    }
  }
  flush();
  return packages;
}

/** Names listed in /etc/apk/world (what the user asked for explicitly). */
export function parseWorld(text: string): string[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((entry) => entry.split(/[<>=~@]/)[0] ?? entry)
    .filter(Boolean);
}

/**
 * Compares apk versions (e.g. 1.2.10-r1 vs 1.2.9-r3), enough for showing
 * updates: numeric parts compare as numbers, then suffixes and revision.
 */
export function compareVersions(a: string, b: string): number {
  const split = (v: string) => {
    const [main = '', revision = '0'] = v.split('-r');
    return { parts: main.split(/[._]/), revision: Number(revision) || 0 };
  };
  const left = split(a);
  const right = split(b);
  const length = Math.max(left.parts.length, right.parts.length);
  for (let i = 0; i < length; i++) {
    const x = left.parts[i] ?? '';
    const y = right.parts[i] ?? '';
    if (x === y) continue;
    const nx = /^\d+/.exec(x)?.[0];
    const ny = /^\d+/.exec(y)?.[0];
    if (nx !== undefined && ny !== undefined && nx !== ny) return Number(nx) - Number(ny);
    // Pre-release suffixes (1.0_rc1) sort before the release (1.0).
    if (x === '') return /^(alpha|beta|pre|rc)/.test(y) ? 1 : -1;
    if (y === '') return /^(alpha|beta|pre|rc)/.test(x) ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return left.revision - right.revision;
}
