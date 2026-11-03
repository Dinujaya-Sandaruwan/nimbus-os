import { lazy, useSyncExternalStore, type ComponentType, type LazyExoticComponent } from 'react';

import { AppCenterIcon } from '@/icons/apps/AppCenterIcon';
import { CalculatorIcon } from '@/icons/apps/CalculatorIcon';
import { CodeIcon } from '@/icons/apps/CodeIcon';
import { FilesIcon } from '@/icons/apps/FilesIcon';
import { MonitorIcon } from '@/icons/apps/MonitorIcon';
import { CinemaIcon } from '@/icons/apps/CinemaIcon';
import { MontageIcon } from '@/icons/apps/MontageIcon';
import { NotesIcon } from '@/icons/apps/NotesIcon';
import { CalendarIcon } from '@/icons/apps/CalendarIcon';
import { MusicIcon } from '@/icons/apps/MusicIcon';
import { PodcastsIcon } from '@/icons/apps/PodcastsIcon';
import { WebIcon } from '@/icons/apps/WebIcon';
import { SettingsIcon } from '@/icons/apps/SettingsIcon';
import { SheetsIcon } from '@/icons/apps/SheetsIcon';
import { SlidesIcon } from '@/icons/apps/SlidesIcon';
import { StudioIcon } from '@/icons/apps/StudioIcon';
import { TerminalIcon } from '@/icons/apps/TerminalIcon';
import { VaultIcon } from '@/icons/apps/VaultIcon';
import { BooksIcon } from '@/icons/apps/BooksIcon';
import { ViewerIcon } from '@/icons/apps/ViewerIcon';
import { WriterIcon } from '@/icons/apps/WriterIcon';

import { GAMES } from './games/manifests';
import { SaanoIcon } from './saano/shared/SaanoIcon';
import type { AppManifest, AppProps } from './types';

/** Every app that ships with Pepol. */
export const APPS: AppManifest[] = [
  {
    id: 'files',
    name: 'Files',
    icon: FilesIcon,
    description: 'Browse the Linux file system',
    keywords: ['finder', 'folders', 'documents', 'explorer', 'browse'],
    load: () => import('./files/FilesApp'),
    window: { width: 880, height: 540, minWidth: 320, minHeight: 280, titlebar: 'overlay' },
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
    id: 'editor',
    name: 'Code',
    icon: CodeIcon,
    description: 'Edit, run and debug code, with extensions',
    keywords: ['editor', 'text', 'ide', 'vscode', 'visual studio code', 'programming', 'notepad'],
    load: () => import('./code/CodeApp'),
    window: { width: 1100, height: 720, minWidth: 520, minHeight: 340 },
    opens: ['folder', 'text', 'code', 'markdown', 'data', 'web'],
  },
  {
    id: 'vault',
    name: 'Vault',
    icon: VaultIcon,
    description: 'A folder of Markdown notes, linked together',
    keywords: ['notes', 'markdown', 'wiki', 'backlinks', 'graph', 'knowledge', 'zettelkasten'],
    load: () => import('./vault/app/VaultApp'),
    window: { width: 1180, height: 760, minWidth: 640, minHeight: 400, titlebar: 'overlay' },
    opens: ['folder', 'markdown'],
    single: true,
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
    id: 'books',
    name: 'Books',
    icon: BooksIcon,
    description: 'Read EPUB books and PDFs with a shelf, highlights, notes and read aloud',
    keywords: ['ebook', 'epub', 'pdf', 'reader', 'library', 'novel', 'kindle'],
    load: () => import('./books/BooksApp'),
    window: { width: 1080, height: 720, minWidth: 460, minHeight: 420, titlebar: 'overlay' },
    opens: ['ebook', 'pdf'],
    prefers: ['ebook', 'pdf'],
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
    id: 'studio',
    name: 'Studio',
    icon: StudioIcon,
    description: 'Edit pictures with layers, selections, adjustments and filters',
    keywords: ['photoshop', 'image', 'photo', 'paint', 'edit', 'layers', 'retouch', 'draw'],
    load: () => import('./studio/StudioApp'),
    window: { width: 1200, height: 780, minWidth: 760, minHeight: 480, titlebar: 'overlay' },
    opens: ['design', 'image'],
  },
  {
    id: 'montage',
    name: 'Montage',
    icon: MontageIcon,
    description: 'Edit video with a timeline, effects, transitions, audio mixing and colour',
    keywords: ['premiere', 'video', 'movie', 'film', 'edit', 'timeline', 'clip', 'nle'],
    load: () => import('./montage/app/MontageApp'),
    window: { width: 1280, height: 800, minWidth: 820, minHeight: 520, titlebar: 'overlay' },
    opens: ['video-project', 'video'],
  },
  {
    id: 'cinema',
    name: 'Cinema',
    icon: CinemaIcon,
    single: true,
    description: 'Watch films with subtitles, chapters and full screen',
    keywords: ['video', 'player', 'movie', 'film', 'subtitles', 'vlc', 'mkv', 'mp4', 'watch'],
    load: () => import('./cinema/app/CinemaApp'),
    window: { width: 1120, height: 680, minWidth: 480, minHeight: 300, titlebar: 'overlay' },
    opens: ['video'],
    prefers: ['video'],
  },
  {
    id: 'writer',
    name: 'Writer',
    icon: WriterIcon,
    description: 'Write documents with styles, tables, pictures and pages',
    keywords: ['word', 'docx', 'document', 'office', 'write', 'letter', 'report', 'rtf', 'odt'],
    group: 'Office',
    load: () => import('./writer/WriterApp'),
    window: { width: 1200, height: 800, minWidth: 720, minHeight: 460, titlebar: 'overlay' },
    opens: ['document', 'pdf'],
  },
  {
    id: 'sheets',
    name: 'Sheets',
    icon: SheetsIcon,
    description: 'Crunch numbers with formulas, charts and tables in workbooks',
    keywords: [
      'excel',
      'spreadsheet',
      'xlsx',
      'csv',
      'workbook',
      'formula',
      'office',
      'table',
      'calc',
      'numbers',
      'budget',
    ],
    group: 'Office',
    load: () => import('./sheets/SheetsApp'),
    window: { width: 1200, height: 800, minWidth: 720, minHeight: 460, titlebar: 'overlay' },
    opens: ['spreadsheet', 'data'],
    prefers: ['data'],
  },
  {
    id: 'slides',
    name: 'Slides',
    icon: SlidesIcon,
    description: 'Build and present slide decks with themes, charts and animations',
    keywords: [
      'powerpoint',
      'pptx',
      'presentation',
      'deck',
      'slideshow',
      'office',
      'impress',
      'keynote',
      'template',
    ],
    group: 'Office',
    load: () => import('./slides/SlidesApp'),
    window: { width: 1200, height: 800, minWidth: 720, minHeight: 460, titlebar: 'overlay' },
    opens: ['presentation'],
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
    id: 'podcasts',
    name: 'Podcasts',
    icon: PodcastsIcon,
    description: 'Follow, stream and download podcasts from any RSS feed',
    keywords: ['podcast', 'rss', 'feed', 'episodes', 'shows', 'listen', 'anchor', 'audio'],
    load: () => import('./podcasts/PodcastsApp'),
    window: { width: 980, height: 620, minWidth: 380, minHeight: 360, titlebar: 'overlay' },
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
    id: 'saano',
    name: 'Saano',
    icon: SaanoIcon,
    description: 'A friendly gamer who plays your games for you, and talks the whole time',
    keywords: ['game', 'games', 'bot', 'buddy', 'character', 'fun', 'play', 'watch', 'autoplay'],
    load: () => import('./saano/app/SaanoApp'),
    window: { width: 540, height: 420, minWidth: 320, minHeight: 300, titlebar: 'overlay' },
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
    name: 'About Pepol',
    icon: SettingsIcon,
    description: 'About this system',
    load: () => import('./about/AboutApp'),
    window: { width: 320, height: 400, resizable: false, titlebar: 'overlay' },
    single: true,
    hidden: true,
  },
  ...GAMES,
];

/** Apps added while Pepol runs (e.g. installed Linux apps), by source. */
const dynamic = new Map<string, AppManifest[]>();
let all: AppManifest[] = APPS;
let byId = new Map(APPS.map((app) => [app.id, app]));
const listeners = new Set<() => void>();

/**
 * Replaces the apps a source contributes. Built-in apps keep their ids:
 * a dynamic app with the same id as one is ignored.
 */
export function setDynamicApps(source: string, apps: AppManifest[]): void {
  if (apps.length === 0 && !dynamic.has(source)) return;
  if (apps.length) dynamic.set(source, apps);
  else dynamic.delete(source);
  const next = new Map(APPS.map((app) => [app.id, app]));
  for (const list of dynamic.values()) {
    for (const app of list) if (!next.has(app.id)) next.set(app.id, app);
  }
  byId = next;
  all = [...next.values()];
  for (const listener of listeners) listener();
}

/** Every app, built-in ones first. */
export function allApps(): AppManifest[] {
  return all;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Every app, updating when apps are added or removed. */
export function useApps(): AppManifest[] {
  return useSyncExternalStore(subscribe, allApps);
}

export function getApp(id: string): AppManifest | undefined {
  return byId.get(id);
}

type AppComponent = LazyExoticComponent<ComponentType<AppProps>>;

/** Lazily loaded app components, created once so React keeps their state. */
const components = new Map<string, AppComponent>(APPS.map((app) => [app.id, lazyApp(app)]));
/** Dynamic apps usually share one component (and so one loader). */
const byLoader = new WeakMap<AppManifest['load'], AppComponent>();

/**
 * Loads `app` when first shown. React keeps a lazy component that failed to
 * load failed for good, so a failed one is forgotten and the next window of
 * the app loads it afresh.
 */
function lazyApp(app: AppManifest): AppComponent {
  const component: AppComponent = lazy(() =>
    app.load().catch((error: unknown) => {
      if (components.get(app.id) === component) components.delete(app.id);
      if (byLoader.get(app.load) === component) byLoader.delete(app.load);
      throw error;
    }),
  );
  return component;
}

export function getAppComponent(id: string): AppComponent | undefined {
  const builtIn = components.get(id);
  if (builtIn) return builtIn;
  const app = byId.get(id);
  if (!app) return undefined;
  let component = byLoader.get(app.load);
  if (!component) {
    component = lazyApp(app);
    byLoader.set(app.load, component);
  }
  return component;
}
