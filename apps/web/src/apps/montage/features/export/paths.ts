/** Where exports are saved and what they're called. */
import { fs } from '@/system/fs';
import { join } from '@/system/fs/paths';

/** Exports start out in ~/Videos, beside imported footage. */
export function exportFolder(): string {
  return join(fs.home(), 'Videos');
}

/** `path` ending in `.extension`, whatever was typed. */
export function withExtension(path: string, extension: string): string {
  const dot = path.lastIndexOf('.');
  const slash = path.lastIndexOf('/');
  const stem = dot > slash + 1 ? path.slice(0, dot) : path;
  return `${stem}.${extension}`;
}
