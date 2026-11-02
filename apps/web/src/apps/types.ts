import type { ComponentType } from 'react';

import type { IconProps } from '@/icons/AppIcon';
import type { FileCategory } from '@/system/fs/types';

export interface AppWindowOptions {
  width: number;
  height: number;
  minWidth?: number;
  minHeight?: number;
  resizable?: boolean;
  /**
   * "overlay" lets the app draw under a transparent title bar; "none" has
   * no title bar at all (the app draws its own and moves the window).
   */
  titlebar?: 'default' | 'overlay' | 'none';
}

/** Arguments an app receives when launched, e.g. a file to open. */
export interface AppLaunchArgs {
  path?: string;
  [key: string]: unknown;
}

export interface AppProps {
  windowId: string;
  args?: AppLaunchArgs;
}

export interface AppManifest {
  id: string;
  name: string;
  icon: ComponentType<IconProps>;
  description: string;
  /** Extra words Search should match. */
  keywords?: string[];
  /** The Launcher folder it sits in, e.g. "Games"; top level if unset. */
  group?: string;
  load: () => Promise<{ default: ComponentType<AppProps> }>;
  window: AppWindowOptions;
  /** Launching again focuses the existing window instead of opening another. */
  single?: boolean;
  /** Not shown in the Launcher, Search or (while running) the Dock. */
  hidden?: boolean;
  /** Not shown in the Launcher or Search, but in the Dock while running. */
  unlisted?: boolean;
  /**
   * Starts the app some other way than opening a window of it here, e.g.
   * a Linux program whose windows appear once it is running.
   */
  launch?: (args?: AppLaunchArgs) => void;
  /** File categories this app can open, most preferred app first. */
  opens?: FileCategory[];
  /**
   * Categories this app opens by default even when an app listed before it
   * also opens them, as Sheets takes .csv files from Code. Each must also
   * be in `opens`.
   */
  prefers?: FileCategory[];
}
