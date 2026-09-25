import type { MotionValue } from 'framer-motion';
import { FolderOpen, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { TrashIcon } from '@/icons/apps/TrashIcon';
import { useSessionStore } from '@/stores/session';
import { useDirectory } from '@/system/fs';
import { draggedPaths, PATHS_MIME } from '@/system/fs/dnd';
import { emptyTrash, trash } from '@/system/fs/operations';
import { trashFilesDir } from '@/system/fs/trash';
import { launchApp } from '@/system/launch';

import { openContextMenu } from '../menu/context-menu';

import { DockItem } from './DockItem';

interface DockTrashProps {
  pointer: MotionValue<number>;
  vertical: boolean;
  baseSize: number;
  maxSize: number;
}

/** The Trash at the end of the dock: shows whether it is full and takes drops. */
export function DockTrash({ pointer, vertical, baseSize, maxSize }: DockTrashProps) {
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;
  const dir = trashFilesDir(home);
  const { entries } = useDirectory(dir);
  const full = entries.length > 0;
  const [over, setOver] = useState(false);

  return (
    <DockItem
      id="trash"
      label="Trash"
      icon={<TrashIcon size={maxSize} full={full} />}
      pointer={pointer}
      vertical={vertical}
      baseSize={baseSize}
      maxSize={maxSize}
      onClick={() => launchApp('files', { path: dir })}
      onContextMenu={(event) =>
        openContextMenu(event, [
          {
            label: 'Open',
            icon: <FolderOpen size={14} />,
            onSelect: () => launchApp('files', { path: dir }),
          },
          { type: 'separator' },
          {
            label: 'Empty Trash…',
            icon: <Trash2 size={14} />,
            danger: true,
            disabled: !full,
            onSelect: () => void emptyTrash(),
          },
        ])
      }
      drop={{
        active: over,
        onDragOver: (event) => {
          // Only items from Linux can be trashed; host files have nothing to delete.
          if (!event.dataTransfer.types.includes(PATHS_MIME)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setOver(true);
        },
        onDragLeave: () => setOver(false),
        onDrop: (event) => {
          event.preventDefault();
          setOver(false);
          const paths = draggedPaths(event.dataTransfer);
          if (paths?.length) void trash(paths);
        },
      }}
    />
  );
}
