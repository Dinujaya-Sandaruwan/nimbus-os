/** Alpine packages that Code's features need in the machine. */
import type { CodeHost } from '../host/types';

/**
 * The packages in `needs` that aren't installed, going by a file each one
 * puts in place.
 */
export async function missingPackages(
  host: CodeHost,
  needs: Record<string, string>,
): Promise<string[]> {
  const entries = Object.entries(needs);
  const found = await Promise.all(entries.map(([, file]) => host.fs.stat(file).catch(() => null)));
  return entries.filter((_, i) => !found[i]).map(([pkg]) => pkg);
}
