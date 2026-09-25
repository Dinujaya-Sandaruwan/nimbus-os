import type { FileEntry } from '@/system/fs';
import { extension } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';

import { DocumentIcon } from './DocumentIcon';
import styles from './FileIcon.module.css';
import { FolderIcon } from './FolderIcon';
import { specialFolderFor } from './special';

interface FileIconProps {
  entry: Pick<FileEntry, 'name' | 'path' | 'type' | 'mode' | 'targetType'>;
  size?: number;
  /** Image thumbnail to show instead of a generic icon. */
  thumbnail?: string | null;
  home?: string;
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
