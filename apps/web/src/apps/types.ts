import type { ComponentType } from 'react';

import type { IconProps } from '@/icons/AppIcon';

export interface AppWindowOptions {
  width: number;
  height: number;
  minWidth?: number;
  minHeight?: number;
  resizable?: boolean;
  /** "overlay" lets the app draw under a transparent title bar. */
  titlebar?: 'default' | 'overlay';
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
  load: () => Promise<{ default: ComponentType<AppProps> }>;
  window: AppWindowOptions;
  /** Launching again focuses the existing window instead of opening another. */
  single?: boolean;
  /** Not shown in the Launcher or Search. */
  hidden?: boolean;
}
