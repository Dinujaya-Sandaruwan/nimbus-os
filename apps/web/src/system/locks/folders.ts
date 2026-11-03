/**
 * Which folders are password protected. Pure, so that it can be tested and used
 * from anywhere. To protect another folder, add its path to one of these lists.
 */
import { normalize } from '../fs/paths';

/** Under ~/Development Tools. */
const PROJECTS = [
  'Next JS/inventry-management-system',
  'Next JS/whatsapp-manager',
  'Node Back-End/Builk-send-emails',
  'Python/akshi-the-robot',
  'Python/akshi-web-app',
  'Python/akshi-robot-main',
  'React/Caissa',
  'React/Caissa Course Platform',
  'React/Caissa-3D-World',
  'React/chesser',
  'React/cpannel',
  'React/internship management system',
  'React/inventory-management-system',
  'React/inventry-management-system',
  'React/Inventry-manatement-system',
];

/** Under ~/Documents. */
const DOCUMENTS = [
  'CaissaChess',
  'Aventrix Digital',
  'For School',
  'Design Tools',
  'For University',
  'IEEE Society',
];

export function lockedFolders(home: string): string[] {
  return [
    ...PROJECTS.map((folder) => `${home}/Development Tools/${folder}`),
    ...DOCUMENTS.map((folder) => `${home}/Documents/${folder}`),
  ];
}

/** The protected folder a path is, or is inside, or null. */
export function lockedRootOf(path: string, home: string): string | null {
  const target = normalize(path);
  return (
    lockedFolders(home).find((root) => target === root || target.startsWith(`${root}/`)) ?? null
  );
}

export function isLockedRoot(path: string, home: string): boolean {
  return lockedFolders(home).includes(normalize(path));
}

/** Whether a protected folder lies somewhere inside this one. */
export function holdsLocked(path: string, home: string): boolean {
  const target = normalize(path);
  const prefix = target === '/' ? '/' : `${target}/`;
  return lockedFolders(home).some((root) => root.startsWith(prefix));
}

const quote = (word: string): string => `'${word.replaceAll("'", `'\\''`)}'`;

/**
 * Hands folders to root, so that Linux itself keeps out the Terminal, Code and
 * every other app. Only the top folder changes. Run as root; a folder that isn't
 * there, or has become a link, is left alone.
 */
export function lockScript(paths: string[]): string {
  if (!paths.length) return 'exit 0';
  const words = paths.map(quote).join(' ');
  return `for d in ${words}; do if [ -d "$d" ] && [ ! -L "$d" ]; then chown 0:0 "$d" && chmod 700 "$d"; fi; done; exit 0`;
}

/** Hands a folder back to the user, for as long as it stays unlocked. Run as root. */
export function unlockScript(path: string, uid: number, gid: number): string {
  return `chown ${uid}:${gid} ${quote(path)} && chmod 755 ${quote(path)}`;
}
