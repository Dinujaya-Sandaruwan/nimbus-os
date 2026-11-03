/** Getting songs into ~/Music: picked, dropped, or the generated samples. */
import { create } from 'zustand';

import { draggedPaths } from '@/system/fs/dnd';
import { importFiles, reportError, transfer } from '@/system/fs/operations';

import { flash } from '../../shared/nav';

import { isAudioFile } from './library';
import { createSampleSongs } from './samples';

const PICKER_TYPES = 'audio/*,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav,.lrc';

interface ImportState {
  /** Songs are being copied in. */
  importing: boolean;
  samples: { done: number; total: number } | null;
}

export const useImportStore = create<ImportState>()(() => ({ importing: false, samples: null }));

/** Lyrics are welcome too, so they end up beside their songs. */
export const isImportable = (name: string): boolean =>
  isAudioFile(name) || name.toLowerCase().endsWith('.lrc');

/** What to say afterwards; lyric files don't count as songs. */
export function importSummary(names: readonly string[]): string {
  const songs = names.filter(isAudioFile).length;
  if (!songs) return 'Those files aren’t songs Music can play.';
  return `Added ${songs} ${songs === 1 ? 'song' : 'songs'} to My Music`;
}

async function run(names: string[], job: () => Promise<unknown>): Promise<void> {
  if (useImportStore.getState().importing) return;
  useImportStore.setState({ importing: true });
  try {
    await job();
    flash(importSummary(names));
  } catch (error) {
    reportError('Couldn’t add the songs', error);
  } finally {
    useImportStore.setState({ importing: false });
  }
}

export function importPicked(files: File[], folder: string): Promise<void> {
  const wanted = files.filter((file) => isImportable(file.name));
  const names = wanted.map((file) => file.name);
  if (!wanted.length) {
    flash(importSummary([]));
    return Promise.resolve();
  }
  return run(names, () => importFiles(wanted, folder));
}

/** Takes what it needs from the drop at once, as the browser clears it right after. */
export function importDropped(data: DataTransfer, folder: string): Promise<void> {
  const paths = draggedPaths(data);
  if (paths) {
    const wanted = paths.filter(isImportable);
    if (!wanted.length) {
      flash(importSummary([]));
      return Promise.resolve();
    }
    return run(wanted, () => transfer(wanted, folder, 'copy'));
  }
  return importPicked(Array.from(data.files), folder);
}

/** Opens the system's file picker. Has to run straight from a click. */
export function chooseFiles(folder: string): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = PICKER_TYPES;
  input.addEventListener('change', () => {
    void importPicked(Array.from(input.files ?? []), folder);
  });
  input.click();
}

export function createSamples(folder: string): void {
  if (useImportStore.getState().samples) return;
  useImportStore.setState({ samples: { done: 0, total: 3 } });
  void createSampleSongs(folder, (done, total) =>
    useImportStore.setState({ samples: { done, total } }),
  )
    .catch((error: unknown) => reportError('Couldn’t create the sample songs', error))
    .finally(() => useImportStore.setState({ samples: null }));
}
