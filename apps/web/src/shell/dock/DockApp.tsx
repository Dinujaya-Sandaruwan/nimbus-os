import type { MotionValue } from 'framer-motion';
import { useState } from 'react';

import type { AppManifest } from '@/apps/types';
import { draggedPaths, PATHS_MIME } from '@/system/fs/dnd';
import { activateApp } from '@/system/launch';
import { openAllWith, opensPaths } from '@/system/open';

import { openContextMenu } from '../menu/context-menu';

import { dockMenu } from './dock-menu';
import { DockItem, type DockDrop } from './DockItem';

interface DockAppProps {
  app: AppManifest;
  pointer: MotionValue<number>;
  vertical: boolean;
  baseSize: number;
  maxSize: number;
  running: boolean;
  bouncing: boolean;
}

/** An app in the dock: opens on click, and opens files and folders dropped on it. */
export function DockApp({ app, maxSize, ...props }: DockAppProps) {
  const [over, setOver] = useState(false);
  const Icon = app.icon;

  // What was dragged is only readable on drop, so the app sorts out there what it opens.
  const drop: DockDrop | undefined = opensPaths(app)
    ? {
        active: over,
        onDragOver: (event) => {
          if (!event.dataTransfer.types.includes(PATHS_MIME)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          setOver(true);
        },
        onDragLeave: () => setOver(false),
        onDrop: (event) => {
          event.preventDefault();
          setOver(false);
          const paths = draggedPaths(event.dataTransfer);
          if (paths?.length) void openAllWith(app, paths);
        },
      }
    : undefined;

  return (
    <DockItem
      {...props}
      id={app.id}
      label={app.name}
      icon={<Icon size={maxSize} />}
      maxSize={maxSize}
      onClick={() => activateApp(app.id)}
      onContextMenu={(event) => openContextMenu(event, dockMenu(app.id))}
      drop={drop}
    />
  );
}
