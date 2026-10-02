/**
 * Caption files in and out: importing an SRT or WebVTT file as a new
 * caption track, and exporting a caption track as one, as Premiere's
 * File › Import and File › Export › Captions do.
 */
import { showDialog } from '@/stores/dialogs';
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { basename } from '@/system/fs/paths';

import {
  formatSubtitles,
  parseSubtitles,
  type SubtitleFormat,
} from '../../shared/captions/subtitles';
import { active, commitSequence } from '../../shared/commands/sequence';
import { cuesFromCaptions, importCaptions, shownCaptionTrack } from '../../shared/edit/captions';
import { chooseExportPath, reportExportError, writeExport } from '../../shared/export/files';
import type { Id } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';

export const IMPORT_CAPTIONS = 'Import Captions';

const CAPTION_FILE = /\.(srt|vtt)$/i;

async function tell(windowId: string, title: string, message: string) {
  await showDialog({
    title,
    message,
    windowId,
    buttons: [{ label: 'OK', value: undefined, role: 'default' }],
  });
}

/** Picks an SRT or WebVTT file and adds its captions to the active sequence as a new track. */
export async function importCaptionFile(store: MontageStore, windowId: string): Promise<void> {
  if (!active(store)) return;
  const path = await showOpenDialog({
    windowId,
    title: IMPORT_CAPTIONS,
    accept: (entry) => CAPTION_FILE.test(entry.name),
    acceptLabel: 'Import',
  });
  if (!path) return;
  const name = basename(path);
  let text: string;
  try {
    text = await fs.readText(path);
  } catch (error) {
    await tell(
      windowId,
      `“${name}” couldn’t be imported`,
      error instanceof Error ? error.message : String(error),
    );
    return;
  }
  const cues = parseSubtitles(text);
  if (!cues.length) {
    await tell(
      windowId,
      `“${name}” has no captions`,
      'Montage reads SubRip (.srt) and WebVTT (.vtt) files.',
    );
    return;
  }
  // The sequence may have changed while the file was read.
  const context = active(store);
  if (!context) return;
  const added = importCaptions(context.sequence, cues, name.replace(CAPTION_FILE, ''));
  commitSequence(store, IMPORT_CAPTIONS, added.sequence, {
    selectedCaptions: [],
  });
}

/**
 * Saves `trackId`, or the shown caption track, of the active sequence as
 * an SRT or WebVTT file.
 */
export async function exportCaptionFile(
  store: MontageStore,
  windowId: string,
  format: SubtitleFormat,
  trackId?: Id,
): Promise<void> {
  const context = active(store);
  if (!context) return;
  const { sequence } = context;
  const track =
    sequence.captionTracks.find((t) => t.id === trackId) ??
    shownCaptionTrack(sequence) ??
    sequence.captionTracks[0];
  const cues = track ? cuesFromCaptions(track, sequence.rate) : [];
  if (!cues.length) {
    await tell(
      windowId,
      'There are no captions to export',
      'Add captions to a captions track first.',
    );
    return;
  }
  const path = await chooseExportPath(
    windowId,
    `${sequence.name}.${format}`,
    format,
    format === 'srt' ? 'Export Captions as SubRip' : 'Export Captions as WebVTT',
  );
  if (!path) return;
  try {
    await writeExport(path, new TextEncoder().encode(formatSubtitles(cues, format)));
  } catch (error) {
    await reportExportError(windowId, path, error);
  }
}
