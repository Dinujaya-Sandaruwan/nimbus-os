import type { FileEntry } from '@/system/fs';
import { extension } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';

import { DocumentIcon } from './DocumentIcon';
import styles from './FileIcon.module.css';
import { FolderIcon, type SpecialFolder } from './FolderIcon';

interface FileIconProps {
  entry: Pick<FileEntry, 'name' | 'path' | 'type' | 'mode' | 'targetType'>;
  size?: number;
  /** Image thumbnail to show instead of a generic icon. */
  thumbnail?: string | null;
  home?: string;
}

const SPECIAL_NAMES: Record<string, SpecialFolder> = {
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

/** Icon for any file system entry, with image thumbnails when available. */
export function FileIcon({ entry, size = 64, thumbnail, home }: FileIconProps) {
  const type = typeOfEntry(entry);
  const alias = entry.type === 'symlink';
  if (type.category === 'folder') {
    return <FolderIcon size={size} special={specialFolderFor(entry.path, home)} alias={alias} />;
  }
  if (thumbnail) {
    return (
      <span className={styles.thumbnail} style={{ width: size, height: size }}>
        <img src={thumbnail} alt="" draggable={false} />
      </span>
    );
  }
  return (
    <DocumentIcon
      size={size}
      category={type.category}
      label={extension(entry.name)}
      alias={alias}
    />
  );
}
