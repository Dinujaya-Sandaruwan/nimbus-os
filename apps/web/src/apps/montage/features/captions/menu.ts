/** Caption commands for the File and Sequence menus. */
import { addCaptionAtPlayhead, newCaptionTrack } from '../../shared/commands/captions';
import { active, commitEdit } from '../../shared/commands/sequence';
import type { MontageEntry } from '../../shared/commands/shortcuts';
import { showCaptionTrack, shownCaptionTrack } from '../../shared/edit/captions';
import type { MontageStore } from '../../shared/store/store';
import { exportCaptionFile, IMPORT_CAPTIONS, importCaptionFile } from './actions';

/** File › Import Captions… */
export function captionImportEntries(store: MontageStore, windowId: string): MontageEntry[] {
  return [
    {
      label: `${IMPORT_CAPTIONS}…`,
      disabled: !active(store),
      onSelect: () => void importCaptionFile(store, windowId),
    },
  ];
}

/** File › Export › Captions, for the shown caption track. */
export function captionExportEntries(store: MontageStore, windowId: string): MontageEntry[] {
  const sequence = active(store)?.sequence;
  const track = sequence && (shownCaptionTrack(sequence) ?? sequence.captionTracks[0]);
  return [
    {
      label: 'Captions',
      disabled: !track?.captions.length,
      submenu: [
        {
          label: 'SubRip Subtitle (.srt)…',
          onSelect: () => void exportCaptionFile(store, windowId, 'srt'),
        },
        {
          label: 'WebVTT (.vtt)…',
          onSelect: () => void exportCaptionFile(store, windowId, 'vtt'),
        },
      ],
    },
  ];
}

/** Sequence › Captions. */
export function captionSequenceEntries(store: MontageStore): MontageEntry[] {
  const sequence = active(store)?.sequence;
  const shown = sequence ? shownCaptionTrack(sequence) : null;
  const first = sequence?.captionTracks[0];
  return [
    {
      label: 'Captions',
      disabled: !sequence,
      submenu: [
        {
          label: 'Add Caption',
          disabled: (shown ?? first)?.locked,
          onSelect: () => {
            addCaptionAtPlayhead(store);
          },
        },
        {
          label: 'New Captions Track',
          onSelect: () => {
            newCaptionTrack(store);
          },
        },
        { type: 'separator' },
        {
          label: 'Show Captions',
          checked: shown !== null,
          disabled: !first,
          onSelect: () => {
            const track = shown ?? first;
            if (track)
              commitEdit(store, shown ? 'Hide Captions' : 'Show Captions', (s) =>
                showCaptionTrack(s, track.id, !shown),
              );
          },
        },
      ],
    },
  ];
}
