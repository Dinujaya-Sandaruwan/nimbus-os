/**
 * The installed Linux apps: every desktop entry in the usual folders, with
 * its icon, rescanned when programs are installed or removed.
 */
import { fs, fsEvents } from '@/system/fs';

import { parseDesktopEntry, programOf, type DesktopEntry } from './desktop-entry';
import { iconUrl, indexIcons } from './icons';
import { KNOWN_PROGRAMS, PROGRAM_FOLDERS } from './known-programs';
import { useLinuxStore } from './store';

const RESCAN_DELAY = 800;

function entryFolders(home: string): string[] {
  // Later folders override earlier ones, so users can adjust entries.
  return [
    '/usr/share/applications',
    '/usr/local/share/applications',
    `${home}/.local/share/applications`,
  ];
}

function watchedFolder(dir: string, home: string): boolean {
  return (
    entryFolders(home).includes(dir) ||
    PROGRAM_FOLDERS.includes(dir) ||
    dir.startsWith('/usr/share/icons') ||
    dir.startsWith('/usr/share/pixmaps') ||
    dir.startsWith(`${home}/.local/share/icons`)
  );
}

/** Parsed entries, kept while their file is unchanged. */
const parsed = new Map<string, { mtime: number; entry: DesktopEntry | null }>();

async function readEntries(home: string): Promise<DesktopEntry[]> {
  const byId = new Map<string, DesktopEntry>();
  for (const folder of entryFolders(home)) {
    const files = await fs.list(folder).catch(() => []);
    for (const file of files) {
      if (!file.name.endsWith('.desktop') || file.type === 'directory') continue;
      const id = file.name.slice(0, -'.desktop'.length);
      let cached = parsed.get(file.path);
      if (cached?.mtime !== file.mtime) {
        const text = await fs.readText(file.path).catch(() => '');
        cached = { mtime: file.mtime, entry: parseDesktopEntry(id, text) };
        parsed.set(file.path, cached);
      }
      // An entry hidden in a later folder hides the earlier one too.
      if (cached.entry) byId.set(id, cached.entry);
      else byId.delete(id);
    }
  }
  for (const known of await installedKnownPrograms(byId)) byId.set(known.id, known);
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The classic X programs that are installed and have no entry of their own. */
async function installedKnownPrograms(byId: Map<string, DesktopEntry>): Promise<DesktopEntry[]> {
  const programs = new Set([...byId.values()].map((entry) => programOf(entry.exec)));
  const missing = KNOWN_PROGRAMS.filter((known) => !byId.has(known.id) && !programs.has(known.id));
  const found = await Promise.all(
    missing.map(async (known) => {
      for (const folder of PROGRAM_FOLDERS) {
        const stat = await fs.stat(`${folder}/${known.exec}`).catch(() => null);
        if (stat && stat.type !== 'directory') return known;
      }
      return null;
    }),
  );
  return found.filter((known): known is DesktopEntry => known !== null);
}

let scanning: Promise<void> | null = null;
let again = false;

async function scan(): Promise<void> {
  const home = fs.home();
  const entries = await readEntries(home);
  const index = await indexIcons(home);
  const icons: Record<string, string> = {};
  await Promise.all(
    entries.map(async (entry) => {
      const url = entry.icon ? await iconUrl(entry.icon, index) : null;
      if (url) icons[entry.id] = url;
    }),
  );
  useLinuxStore.setState({ entries, icons });
}

/** Reads the installed apps again; resolves once the Launcher has them. */
export function rescanApps(): Promise<void> {
  if (scanning) {
    again = true;
    return scanning;
  }
  scanning = scan()
    .catch(() => undefined)
    .finally(() => {
      scanning = null;
      if (again) {
        again = false;
        void rescanApps();
      }
    });
  return scanning;
}

let started: Promise<void> | null = null;

/** Scans once, then again whenever an app folder changes. */
export function startCatalog(): Promise<void> {
  if (started) return started;
  let timer: ReturnType<typeof setTimeout> | undefined;
  fsEvents.on('change', ({ dirs }) => {
    const home = fs.home();
    if (!dirs.some((dir) => watchedFolder(dir, home))) return;
    clearTimeout(timer);
    timer = setTimeout(() => void rescanApps(), RESCAN_DELAY);
  });
  started = rescanApps();
  return started;
}
