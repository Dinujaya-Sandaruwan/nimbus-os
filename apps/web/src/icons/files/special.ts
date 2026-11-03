import type { SpecialFolder } from './FolderIcon';

const SPECIAL_NAMES: Record<string, SpecialFolder> = {
  Books: 'books',
  Desktop: 'desktop',
  Documents: 'documents',
  Downloads: 'downloads',
  Music: 'music',
  Pictures: 'pictures',
  Videos: 'videos',
};

/** The special folder symbol for a path, if it has one. */
export function specialFolderFor(path: string, home?: string): SpecialFolder | undefined {
  if (path === '/') return 'root';
  if (home && path === home) return 'home';
  if (home && path === `${home}/.local/share/Trash/files`) return 'trash';
  if (home && path.startsWith(`${home}/`) && !path.slice(home.length + 1).includes('/')) {
    return SPECIAL_NAMES[path.slice(home.length + 1)];
  }
  return undefined;
}
