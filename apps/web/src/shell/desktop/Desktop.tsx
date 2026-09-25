import { SquareTerminal, Image as ImageIcon } from 'lucide-react';

import { getApp } from '@/apps/registry';
import { launchApp } from '@/system/launch';

import { ControlCenter } from '../control-center/ControlCenter';
import { Dock } from '../dock/Dock';
import { openContextMenu } from '../menu/context-menu';
import { ContextMenuLayer } from '../menu/ContextMenuLayer';
import type { MenuEntry } from '../menu/types';
import { MenuBar } from '../menubar/MenuBar';
import { WindowManager } from '../window/WindowManager';

import styles from './Desktop.module.css';
import { Wallpaper } from './Wallpaper';

function desktopMenu(): MenuEntry[] {
  return [
    {
      label: 'New Terminal Window',
      icon: <SquareTerminal size={14} />,
      onSelect: () => launchApp('terminal'),
    },
    { type: 'separator' },
    {
      label: 'Change Wallpaper…',
      icon: <ImageIcon size={14} />,
      disabled: !getApp('settings'),
      onSelect: () => launchApp('settings', { pane: 'wallpaper' }),
    },
  ];
}

/** The desktop: wallpaper, windows, menu bar, dock and shared overlays. */
export function Desktop() {
  return (
    <div className={styles.desktop}>
      <Wallpaper />
      <div
        className={styles.surface}
        onContextMenu={(event) => openContextMenu(event, desktopMenu())}
      />
      <WindowManager />
      <Dock />
      <MenuBar />
      <ControlCenter />
      <ContextMenuLayer />
    </div>
  );
}
