import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

import { AppCenterIcon } from '@/icons/apps/AppCenterIcon';
import { CalculatorIcon } from '@/icons/apps/CalculatorIcon';
import { DisplayIcon } from '@/icons/apps/DisplayIcon';
import { EditorIcon } from '@/icons/apps/EditorIcon';
import { FilesIcon } from '@/icons/apps/FilesIcon';
import { MonitorIcon } from '@/icons/apps/MonitorIcon';
import { NotesIcon } from '@/icons/apps/NotesIcon';
import { CalendarIcon } from '@/icons/apps/CalendarIcon';
import { MusicIcon } from '@/icons/apps/MusicIcon';
import { WebIcon } from '@/icons/apps/WebIcon';
import { SettingsIcon } from '@/icons/apps/SettingsIcon';
import { TerminalIcon } from '@/icons/apps/TerminalIcon';
import { ViewerIcon } from '@/icons/apps/ViewerIcon';

import type { AppManifest, AppProps } from './types';

/** Every app that ships with Nimbus. */
export const APPS: AppManifest[] = [
  {
    id: 'files',
    name: 'Files',
    icon: FilesIcon,
    description: 'Browse the Linux file system',
    keywords: ['finder', 'folders', 'documents', 'explorer', 'browse'],
    load: () => import('./files/FilesApp'),
    window: { width: 880, height: 540, minWidth: 420, minHeight: 280, titlebar: 'overlay' },
  },
  {
    id: 'terminal',
    name: 'Terminal',
    icon: TerminalIcon,
    description: 'A shell in the Linux system',
    keywords: ['shell', 'console', 'command line', 'bash', 'ash'],
    load: () => import('./terminal/TerminalApp'),
    window: { width: 720, height: 460, minWidth: 360, minHeight: 200 },
  },
  {
    id: 'display',
    name: 'Display',
    icon: DisplayIcon,
    description: 'The Linux graphical desktop, for X11 programs',
    keywords: ['x11', 'xorg', 'graphics', 'gui', 'desktop', 'screen', 'vnc', 'jwm'],
    load: () => import('./display/DisplayApp'),
    window: { width: 1024, height: 680, minWidth: 480, minHeight: 320 },
    single: true,
  },
  {
    id: 'editor',
    name: 'Editor',
    icon: EditorIcon,
    description: 'Edit text and code',
    keywords: ['text', 'code', 'notepad', 'ide', 'monaco', 'write'],
    load: () => import('./editor/EditorApp'),
    window: { width: 820, height: 560, minWidth: 380, minHeight: 240 },
    opens: ['text', 'code', 'markdown', 'data', 'web'],
  },
  {
    id: 'monitor',
    name: 'System Monitor',
    icon: MonitorIcon,
    description: 'Processes, CPU, memory and network',
    keywords: ['activity', 'task manager', 'processes', 'cpu', 'memory', 'top', 'kill'],
    load: () => import('./monitor/MonitorApp'),
    window: { width: 820, height: 560, minWidth: 520, minHeight: 360, titlebar: 'overlay' },
    single: true,
  },
  {
    id: 'viewer',
    name: 'Viewer',
    icon: ViewerIcon,
    description: 'View pictures and PDF documents',
    keywords: ['preview', 'image', 'photo', 'pdf', 'picture'],
    load: () => import('./viewer/ViewerApp'),
    window: { width: 820, height: 600, minWidth: 420, minHeight: 300, titlebar: 'overlay' },
    opens: ['image', 'pdf'],
  },
  {
    id: 'notes',
    name: 'Notes',
    icon: NotesIcon,
    description: 'Quick notes and checklists, saved as Markdown',
    keywords: ['memo', 'todo', 'checklist', 'markdown', 'write'],
    load: () => import('./notes/NotesApp'),
    window: { width: 820, height: 540, minWidth: 480, minHeight: 300, titlebar: 'overlay' },
    single: true,
  },
  {
    id: 'calendar',
    name: 'Calendar',
    icon: CalendarIcon,
    description: 'Events and schedules, stored as iCalendar files',
    keywords: ['events', 'schedule', 'date', 'agenda', 'ics'],
    load: () => import('./calendar/CalendarApp'),
    window: { width: 960, height: 640, minWidth: 420, minHeight: 360, titlebar: 'overlay' },
    single: true,
  },
  {
    id: 'music',
    name: 'Music',
    icon: MusicIcon,
    description: 'Play the songs in your Music folder',
    keywords: ['audio', 'songs', 'player', 'mp3', 'album', 'playlist'],
    load: () => import('./music/MusicApp'),
    window: { width: 980, height: 620, minWidth: 380, minHeight: 360, titlebar: 'overlay' },
    opens: ['audio'],
    single: true,
  },
  {
    id: 'web',
    name: 'Web',
    icon: WebIcon,
    description: 'Browse the web, and open HTML files',
    keywords: ['browser', 'internet', 'www', 'http', 'html', 'safari', 'surf'],
    load: () => import('./web/WebApp'),
    window: { width: 1040, height: 700, minWidth: 360, minHeight: 320, titlebar: 'overlay' },
    opens: ['web'],
    single: true,
  },
  {
    id: 'calculator',
    name: 'Calculator',
    icon: CalculatorIcon,
    description: 'Basic and scientific calculations',
    keywords: ['math', 'calc', 'arithmetic', 'scientific'],
    load: () => import('./calculator/CalculatorApp'),
    window: { width: 260, height: 420, resizable: false, titlebar: 'overlay' },
  },
  {
    id: 'appcenter',
    name: 'App Center',
    icon: AppCenterIcon,
    description: 'Install software from Alpine Linux',
    keywords: ['store', 'packages', 'apk', 'install', 'software', 'apps'],
    load: () => import('./appcenter/AppCenterApp'),
    window: { width: 980, height: 640, minWidth: 620, minHeight: 400, titlebar: 'overlay' },
    single: true,
  },
  {
    id: 'settings',
    name: 'Settings',
    icon: SettingsIcon,
    description: 'Appearance, wallpaper, dock, sound and more',
    keywords: ['preferences', 'system settings', 'control panel', 'wallpaper', 'dark mode'],
    load: () => import('./settings/SettingsApp'),
    window: { width: 860, height: 600, minWidth: 620, minHeight: 420, titlebar: 'overlay' },
    single: true,
  },
  {
    id: 'about',
    name: 'About Nimbus',
    icon: SettingsIcon,
    description: 'About this system',
    load: () => import('./about/AboutApp'),
    window: { width: 320, height: 400, resizable: false, titlebar: 'overlay' },
    single: true,
    hidden: true,
  },
];

const byId = new Map(APPS.map((app) => [app.id, app]));

export function getApp(id: string): AppManifest | undefined {
  return byId.get(id);
}

/** Lazily loaded app components, created once so React keeps their state. */
const components = new Map<string, LazyExoticComponent<ComponentType<AppProps>>>(
  APPS.map((app) => [app.id, lazy(app.load)]),
);

export function getAppComponent(id: string) {
  return components.get(id);
}
