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
  for (const name of names) {
    if (!isPackageName(name)) throw new Error(`Invalid package name: ${name}`);
  }
  const first: { error: string | null } = { error: null };
  const handle = (text: string) => {
    const line = parseApkLine(text);
    if (!line) return;
    if (line.kind === 'error') first.error ??= line.message;
    onLine(line);
  };
  const stdout = lineSplitter(handle);
  const stderr = lineSplitter(handle);
  const args = [command === 'update' ? '' : '--progress-fd 2', command, ...names]
    .filter(Boolean)
    .join(' ');
  const result = await machine.agent.exec(`apk ${args}`, {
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
