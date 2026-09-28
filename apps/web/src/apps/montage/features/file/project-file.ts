/** What a Montage window saves, and what its project is called. */
import { basename } from '@/system/fs/paths';

import { PROJECT_EXTENSION, type ProjectFile, type SavedView } from '../../shared/model/file';
import type { MontageState } from '../../shared/store/store';

export const isProjectFile = (name: string): boolean =>
  name.toLowerCase().endsWith(`.${PROJECT_EXTENSION}`);

/** The window's name for a project at `path`: the file name without `.montage`. */
export const projectName = (path: string): string =>
  basename(path).replace(/\.montage$/i, '') || 'Untitled';

/** What goes in the file: the project and the Timelines open on it. */
export function projectFile(state: MontageState): ProjectFile {
  const views: Record<string, SavedView> = {};
  for (const id of state.openSequences) {
    const view = state.views[id];
    if (view) views[id] = { playhead: view.playhead, zoom: view.zoom, scroll: view.scroll };
  }
  return {
    project: state.project,
    session: {
      openSequences: state.openSequences,
      activeSequenceId: state.activeSequenceId,
      views,
    },
  };
}
