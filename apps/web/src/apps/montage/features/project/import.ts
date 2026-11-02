/**
 * Importing files into the project. Folders come in as bins holding what
 * they contain, files Montage can't play inside them are passed over, and
 * each media file is probed so the project knows its length, size and
 * streams without opening it again.
 */
import { fs, type FileEntry } from '@/system/fs';
import { basename } from '@/system/fs/paths';

import { createBin, createMediaItem } from '../../shared/model/create';
import type { Id, MediaInfo, Project, ProjectItem } from '../../shared/model/types';
import { isImportable, probeMedia } from '../../shared/media/probe';
import { addItems, uniqueName } from '../../shared/model/items';

/** The filesystem and prober, swapped out in tests. */
export interface ImportDeps {
  stat: (path: string) => Promise<Pick<FileEntry, 'type' | 'targetType'> | null>;
  list: (path: string) => Promise<Pick<FileEntry, 'name' | 'path' | 'type' | 'targetType'>[]>;
  probe: (path: string) => Promise<MediaInfo>;
}

const DEFAULT_DEPS: ImportDeps = { stat: fs.stat, list: fs.list, probe: probeMedia };

export interface ImportFailure {
  path: string;
  message: string;
}

export interface ImportResult {
  project: Project;
  /** The items made for the chosen paths, not counting what's inside bins. */
  added: Id[];
  failures: ImportFailure[];
}

export interface ImportOptions {
  onProgress?: (done: number, total: number) => void;
  deps?: ImportDeps;
}

/** Files that came in without a stream this browser can't decode, which would otherwise just be missing. */
export function partlyImported(items: readonly ProjectItem[]): string[] {
  const notes: string[] = [];
  for (const item of items) {
    if (item.kind !== 'media') continue;
    const { videoCodec, audioCodec, hasVideo, hasAudio } = item.info;
    if (videoCodec && !hasVideo)
      notes.push(
        `${item.name}: this browser can’t decode its ${videoCodec.toUpperCase()} video, so only the sound came in.`,
      );
    if (audioCodec && !hasAudio)
      notes.push(
        `${item.name}: this browser can’t decode its ${audioCodec.toUpperCase()} audio, so only the picture came in.`,
      );
  }
  return notes;
}

export const isFolder = (entry: Pick<FileEntry, 'type' | 'targetType'>) =>
  entry.type === 'directory' || (entry.type === 'symlink' && entry.targetType === 'directory');

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Imports `paths` into the bin `binId` (null for the top level). */
export async function importPaths(
  project: Project,
  paths: readonly string[],
  binId: Id | null,
  { onProgress, deps = DEFAULT_DEPS }: ImportOptions = {},
): Promise<ImportResult> {
  const bins: ProjectItem[] = [];
  // Each file notes its place in `added` when it was chosen itself.
  const files: { path: string; binId: Id | null; slot: number | null }[] = [];
  const added: (Id | null)[] = [];
  const failures: ImportFailure[] = [];

  // Bins get their names now, so two folders called the same stay apart.
  const binName = (name: string, parent: Id | null) =>
    uniqueName(addItems(project, bins), name, parent);

  const walk = async (dir: string, parent: Id) => {
    const children = await deps.list(dir);
    children.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const child of children) {
      if (child.name.startsWith('.')) continue;
      if (isFolder(child)) {
        const bin = createBin(binName(child.name, parent), parent);
        bins.push(bin);
        await walk(child.path, bin.id);
      } else if (isImportable(child.name)) {
        files.push({ path: child.path, binId: parent, slot: null });
      }
    }
  };

  for (const path of paths) {
    try {
      const entry = await deps.stat(path);
      if (!entry) throw new Error('The file can’t be found.');
      if (isFolder(entry)) {
        const bin = createBin(binName(basename(path), binId), binId);
        bins.push(bin);
        added.push(bin.id);
        await walk(path, bin.id);
      } else if (isImportable(path)) {
        files.push({ path, binId, slot: added.length });
        added.push(null);
      } else {
        throw new Error('Montage can’t import this kind of file.');
      }
    } catch (error) {
      failures.push({ path, message: messageOf(error) });
    }
  }

  const media: ProjectItem[] = [];
  onProgress?.(0, files.length);
  for (const [index, file] of files.entries()) {
    try {
      const item = createMediaItem(file.path, await deps.probe(file.path), file.binId);
      media.push(item);
      if (file.slot !== null) added[file.slot] = item.id;
    } catch (error) {
      failures.push({ path: file.path, message: messageOf(error) });
    }
    onProgress?.(index + 1, files.length);
  }

  return {
    project: addItems(project, [...bins, ...media]),
    added: added.filter((id) => id !== null),
    failures,
  };
}
