/**
 * Package management in the guest through apk: reading what is available
 * and installed, and running operations with live output.
 */
import { fs } from '../fs';
import { machine } from '../vm/machine';

import { lineSplitter, parseApkLine, type ApkLine } from './apk-output';
import { parseApkDatabase, parseWorld, type PackageInfo } from './apkindex';

export type { PackageInfo, ApkLine };

/** On the 9p root (not tmpfs) so the desktop can read it directly. */
const INDEX_DIR = '/var/lib/nimbus';
const INDEX_DUMP = `${INDEX_DIR}/apkindex`;

/**
 * Extracts every cached repository index into one text file, each preceded
 * by an `R:` line naming its repository, for the desktop to read directly.
 * Signed indexes are two gzip members holding one tar stream; busybox tar
 * reads them as a whole.
 */
const DUMP_INDEXES = `
mkdir -p ${INDEX_DIR}
out=${INDEX_DUMP}.$$
: > "$out"
for f in /var/cache/apk/APKINDEX.*.tar.gz; do
  [ -e "$f" ] || continue
  printf 'R:%s\\n\\n' "$(tar -xzOf "$f" DESCRIPTION 2>/dev/null | head -n 1)" >> "$out"
  tar -xzOf "$f" APKINDEX >> "$out" 2>/dev/null
  printf '\\n' >> "$out"
done
chmod 644 "$out" && mv "$out" ${INDEX_DUMP}
`;

/** Package names apk accepts; anything else never reaches the shell. */
const NAME = /^[a-z0-9][a-z0-9+._-]*$/i;

export function isPackageName(name: string): boolean {
  return NAME.test(name) && name.length <= 128;
}

/** Everything the configured repositories offer (empty before `apk update`). */
export async function readAvailable(): Promise<PackageInfo[]> {
  const result = await machine.agent.exec(DUMP_INDEXES);
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || 'The package index could not be read');
  }
  return parseApkDatabase(await fs.readText(INDEX_DUMP));
}

export async function readInstalled(): Promise<{ packages: PackageInfo[]; world: string[] }> {
  const [installed, world] = await Promise.all([
    fs.readText('/lib/apk/db/installed'),
    fs.readText('/etc/apk/world').catch(() => ''),
  ]);
  return { packages: parseApkDatabase(installed), world: parseWorld(world) };
}

/**
 * X brings Mesa, but its software renderer, the only one the emulated
 * graphics card can use, is packaged apart; without it programs that draw
 * with OpenGL crash. Images from before it was preinstalled get it with the
 * next package change.
 */
const ADD_SOFTWARE_GL =
  'apk info -e mesa >/dev/null && ! apk info -e mesa-dri-gallium >/dev/null && ' +
  'apk add mesa-dri-gallium';

export async function addSoftwareGl(): Promise<void> {
  await machine.agent.exec(ADD_SOFTWARE_GL);
}

export interface ApkResult {
  ok: boolean;
  /** The first error apk reported, if it failed. */
  error: string | null;
}

/** Runs a shell script as root, reporting apk's parsed output lines. */
async function streamApk(
  script: string,
  onLine: (line: ApkLine) => void,
  signal?: AbortSignal,
): Promise<ApkResult> {
  const first: { error: string | null } = { error: null };
  const handle = (text: string) => {
    const line = parseApkLine(text);
    if (!line) return;
    if (line.kind === 'error') first.error ??= line.message;
    onLine(line);
  };
  const stdout = lineSplitter(handle);
  const stderr = lineSplitter(handle);
  const result = await machine.agent.exec(script, {
    signal,
    onStdout: (data) => stdout.push(data),
    onStderr: (data) => stderr.push(data),
  });
  stdout.flush();
  stderr.flush();
  // apk update exits non-zero when a repository is unreachable but still
  // prints its warnings; treat any non-zero exit as a failure.
  if (result.code !== 0) {
    first.error ??= result.stderr.trim().split('\n').pop() ?? `apk exited with ${result.code}`;
  }
  return { ok: result.code === 0, error: first.error };
}

function checkNames(names: string[]): void {
  for (const name of names) {
    if (!isPackageName(name)) throw new Error(`Invalid package name: ${name}`);
  }
}

/**
 * Runs `apk <command> <names…>` as root, reporting parsed output lines.
 * Byte progress is requested on stderr for commands that download.
 */
export async function runApk(
  command: 'add' | 'del' | 'update' | 'upgrade',
  names: string[],
  onLine: (line: ApkLine) => void,
  signal?: AbortSignal,
): Promise<ApkResult> {
  checkNames(names);
  const args = [command === 'update' ? '' : '--progress-fd 2', command, ...names]
    .filter(Boolean)
    .join(' ');
  return streamApk(`apk ${args}`, onLine, signal);
}

/*
 * `apk add` downloads each package as it installs it, and stopping it
 * halfway leaves files on disk that no package owns. So installs download
 * first, into apk's cache where `apk add` looks for them, and can be
 * stopped then; installing from there is quick and runs to the end.
 */
const CACHE = '/var/cache/apk';
/** Where downloads land before they get the names apk's cache uses. */
const STAGE = `${CACHE}/.nimbus-download`;
/** The cache files a download added, one per line. */
const STAGED = `${CACHE}/.nimbus-staged`;

/** Deletes whatever a download left behind. */
const DISCARD = `
rm -rf ${STAGE}
[ -f ${STAGED} ] && xargs rm -f < ${STAGED}
rm -f ${STAGED}
`;

/**
 * Downloads what `apk add "$@"` would install and is missing. Cached
 * packages are named after the first four bytes of their checksum, which
 * only the repository index has (its `C:` line comes before `P:`).
 */
const DOWNLOAD = String.raw`
mkdir -p STAGE || exit 1
plan=$(apk add --simulate "$@" 2>STAGE/err) || { cat STAGE/err >&2; exit 1; }
wanted=$(printf '%s\n' "$plan" |
  sed -En 's/^\([0-9]+\/[0-9]+\) (Installing|Upgrading|Replacing|Downgrading) ([^ ]+) \((.* -> )?([^)]+)\).*/\2=\4/p')
[ -n "$wanted" ] || exit 0
apk fetch --progress-fd 2 -o STAGE $(printf '%s\n' $wanted | sed 's/=.*//') || exit 1
for f in CACHE/APKINDEX.*.tar.gz; do tar -xzOf "$f" APKINDEX; done |
  awk '/^C:Q1/ { c = substr($0, 5) } /^P:/ { p = substr($0, 3) } /^V:/ { print p "=" substr($0, 3), c }' > STAGE/sums
printf '%s\n' $wanted | while IFS== read -r name version; do
  sum=$(awk -v w="$name=$version" '$1 == w { print $2; exit }' STAGE/sums)
  hash=$(printf '%s' "$sum" | base64 -d | od -An -tx1 -N4 | tr -d ' \n')
  file=CACHE/$name-$version.$hash.apk
  [ -e "$file" ] && continue
  mv "STAGE/$name-$version.apk" "$file" && echo "$file" >> STAGED
done
rm -rf STAGE
`
  .replaceAll('STAGED', STAGED)
  .replaceAll('STAGE', STAGE)
  .replaceAll('CACHE', CACHE);

/**
 * Installs from what downloadPackages fetched, then deletes the downloads
 * unless the system keeps a package cache.
 */
const INSTALL = `
apk --cache-dir ${CACHE} --progress-fd 2 add "$@"
code=$?
${DISCARD}
[ -e /etc/apk/cache ] || rm -f ${CACHE}/*.apk ${CACHE}/installed
exit $code
`;

function withNames(script: string, names: string[]): string {
  checkNames(names);
  return `set -- ${names.join(' ')}\n${script}`;
}

/** The first half of an install, which may be stopped through `signal`. */
export async function downloadPackages(
  names: string[],
  onLine: (line: ApkLine) => void,
  signal?: AbortSignal,
): Promise<ApkResult> {
  return streamApk(withNames(DISCARD + DOWNLOAD, names), onLine, signal);
}

/** Deletes a stopped download. */
export async function discardDownload(): Promise<void> {
  await machine.agent.exec(DISCARD);
}

/** The second half of an install. */
export async function installDownloaded(
  names: string[],
  onLine: (line: ApkLine) => void,
): Promise<ApkResult> {
  return streamApk(withNames(INSTALL, names), onLine);
}
