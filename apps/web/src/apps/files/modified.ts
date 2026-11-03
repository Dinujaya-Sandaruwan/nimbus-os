/**
 * When something was last changed, or a dash when that isn't known. A file with
 * no recorded time reads zero, which would otherwise show as a day in 1970.
 */
export function modifiedText(mtime: number, format: (date: Date) => string): string {
  return mtime > 0 ? format(new Date(mtime)) : '—';
}
