/** What can honestly be said about a film's file, from its name and size alone. */

const CONTAINERS: Record<string, string> = {
  mp4: 'MP4',
  m4v: 'M4V',
  mkv: 'Matroska',
  webm: 'WebM',
  mov: 'QuickTime',
};

/** Going by the file's extension: nothing in the browser reads the container itself. */
export function containerOf(name: string): string | null {
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  return CONTAINERS[extension] ?? null;
}

/** The file's size over its length, so picture and sound together, averaged over the film. */
export function bitrateLabel(bytes: number | null, seconds: number): string | null {
  if (!bytes || !Number.isFinite(seconds) || seconds <= 0) return null;
  const bits = (bytes * 8) / seconds;
  if (bits >= 1e6) return `${(bits / 1e6).toFixed(1)} Mbit/s`;
  return `${Math.round(bits / 1e3)} kbit/s`;
}
