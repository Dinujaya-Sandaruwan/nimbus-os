// Which of the owner's folders go into ~/Documents, and what stays behind.
// Kept apart from pack-documents.mjs so that the choices can be tested.
import { join } from 'node:path';

import { GENERATED_DIRS, isAlwaysSkipped, isSecretFile } from './project-filter.mjs';

/** The emulator reads a whole file into memory the first time it's opened. */
export const MAX_FILE = 100e6;

/** Folders that travel and what they're called in the guest, under the owner's Documents folder. */
export function documentSources(documents) {
  const userFiles = join(documents, 'User Files (Dinujaya)');
  return [
    { name: 'Knowledge', from: join(documents, 'Knowledge') },
    { name: 'My Notes', from: join(documents, 'My-Notess') },
    { name: 'CaissaChess', from: join(documents, 'CaissaChess') },
    { name: 'For School', from: join(userFiles, 'For School') },
    { name: 'Design Tools', from: join(userFiles, 'Design Tools') },
    { name: 'For University', from: join(userFiles, 'For Univercity') },
  ];
}

/**
 * The single files named in a list, one path per line. A blank line or one starting
 * with # is skipped, and ~ means the home folder. The list stays out of git, because
 * these names are the owner's.
 */
export function looseFilesIn(text, home) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => (line === '~' || line.startsWith('~/') ? join(home, line.slice(1)) : line));
}

/** Folders the owner asked for that start empty. */
export const EMPTY_FOLDERS = ['Aventrix Digital', 'IEEE Society'];

/**
 * Why a folder stays behind, or null if it travels. Hidden folders do travel:
 * an Obsidian vault's settings live in `.obsidian`.
 */
export function folderSkipReason(name) {
  if (name === '.git') return 'version history';
  if (GENERATED_DIRS.has(name) || isAlwaysSkipped(name)) return 'generated or installed';
  return null;
}

/**
 * Why a file stays behind, or null if it travels. Unlike the projects pack this
 * one never leaves the owner's machine, so archives and databases stay in.
 */
export function fileSkipReason(name, size) {
  if (isAlwaysSkipped(name)) return 'system file';
  if (isSecretFile(name)) return 'credentials';
  if (size > MAX_FILE) return 'too large';
  return null;
}
