import {
  Bell,
  Image,
  Keyboard,
  Monitor,
  Palette,
  PanelBottom,
  UserRound,
  Volume2,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';

import { AppearancePane } from './panes/AppearancePane';
import { DockPane } from './panes/DockPane';
import { GeneralPane } from './panes/GeneralPane';
import { KeyboardPane } from './panes/KeyboardPane';
import { NetworkPane } from './panes/NetworkPane';
import { NotificationsPane } from './panes/NotificationsPane';
import { SoundPane } from './panes/SoundPane';
import { UsersPane } from './panes/UsersPane';
import { WallpaperPane } from './panes/WallpaperPane';

export interface Pane {
  id: string;
  title: string;
  icon: LucideIcon;
  /** Tile colour behind the icon. */
  color: string;
  keywords: string[];
  component: ComponentType;
}

const GENERAL: Pane = {
  id: 'general',
  title: 'General',
  icon: Monitor,
  color: 'hsl(220 10% 55%)',
  keywords: ['about', 'version', 'kernel', 'storage', 'reset', 'save'],
  component: GeneralPane,
};

export const PANES: Pane[] = [
  GENERAL,
  {
    id: 'appearance',
    title: 'Appearance',
    icon: Palette,
    color: 'hsl(222 12% 22%)',
    keywords: ['dark', 'light', 'theme', 'accent', 'colour', 'color', 'transparency', 'motion'],
    component: AppearancePane,
  },
  {
    id: 'wallpaper',
    title: 'Wallpaper',
    icon: Image,
    color: 'hsl(195 85% 48%)',
    keywords: ['background', 'desktop', 'picture', 'photo'],
    component: WallpaperPane,
  },
  {
    id: 'dock',
    title: 'Dock & Menu Bar',
    icon: PanelBottom,
    color: 'hsl(222 12% 22%)',
    keywords: ['dock', 'magnification', 'hide', 'position', 'clock', '24-hour', 'seconds'],
    component: DockPane,
  },
  {
    id: 'sound',
    title: 'Sound',
    icon: Volume2,
    color: 'hsl(350 80% 58%)',
    keywords: ['volume', 'mute', 'alert', 'effects', 'audio'],
    component: SoundPane,
  },
  {
    id: 'notifications',
    title: 'Notifications',
    icon: Bell,
    color: 'hsl(4 82% 58%)',
    keywords: ['do not disturb', 'focus', 'banners'],
    component: NotificationsPane,
  },
  {
    id: 'network',
    title: 'Network',
    icon: Wifi,
    color: 'hsl(212 90% 55%)',
    keywords: ['internet', 'relay', 'ip', 'dns', 'wifi'],
    component: NetworkPane,
  },
  {
    id: 'users',
    title: 'Users & Login',
    icon: UserRound,
    color: 'hsl(212 90% 55%)',
    keywords: ['password', 'name', 'account', 'log out', 'login'],
    component: UsersPane,
  },
  {
    id: 'keyboard',
    title: 'Keyboard',
    icon: Keyboard,
    color: 'hsl(220 10% 55%)',
    keywords: ['shortcuts', 'keys', 'bindings'],
    component: KeyboardPane,
  },
];

export function findPane(id: unknown): Pane {
  return PANES.find((pane) => pane.id === id) ?? GENERAL;
}

export function matchesPane(pane: Pane, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || pane.title.toLowerCase().includes(q) || pane.keywords.some((k) => k.includes(q));
}
