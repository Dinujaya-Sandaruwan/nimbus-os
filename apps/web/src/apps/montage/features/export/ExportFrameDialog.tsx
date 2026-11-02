/**
 * File › Export › Frame (Ctrl+Shift+E), as the Program monitor's camera
 * button: the sequence's picture at the playhead, full size, saved as a PNG
 * or JPEG in the file system or downloaded to the host computer.
 */
import { useEffect, useRef, useState } from 'react';

import { basename } from '@/system/fs/paths';

import { exportStill, type StillFormat } from '../../shared/export/still';
import { getSequence } from '../../shared/model/lookup';
import { useMontageStore } from '../../shared/store/store';
import { formatTimecode } from '../../shared/time';
import { Dialog, DialogSection } from '../../shared/ui/Dialog';
import { Select } from '../../shared/ui/Select';
import {
  chooseExportPath,
  DESTINATIONS,
  downloadExport,
  reportExportError,
  writeExport,
  type ExportDestination,
} from '../../shared/export/files';
import styles from './Export.module.css';
import { stillName } from './paths';

const STILL_FORMATS: readonly { id: StillFormat; label: string; extension: string }[] = [
  { id: 'png', label: 'PNG', extension: 'png' },
  { id: 'jpeg', label: 'JPEG', extension: 'jpg' },
];

export function ExportFrameDialog({
  onClose,
  windowId,
}: {
  onClose: () => void;
  windowId: string;
}) {
  const store = useMontageStore();
  // The frame and sequence as they were when asked for, even if playback moves on.
  const [{ project, sequence, frame }] = useState(() => {
    const state = store.getState();
    return {
      project: state.project,
      sequence: getSequence(state.project, state.activeSequenceId),
      frame: state.dialog?.kind === 'export-frame' ? state.dialog.frame : 0,
    };
  });
  const [format, setFormat] = useState<StillFormat>('png');
  const [destination, setDestination] = useState<ExportDestination>('files');
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    // Set here as well as in useRef: Strict Mode runs the cleanup once on mount.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  if (!sequence) {
    return (
      <Dialog title="Export Frame" onOk={onClose} onCancel={onClose} okDisabled>
        <p className={styles.summary}>Open a sequence to export a frame of it.</p>
      </Dialog>
    );
  }

  const timecode = formatTimecode(frame, sequence.rate);
  const extension = STILL_FORMATS.find((f) => f.id === format)?.extension ?? format;

  const save = async () => {
    const name = stillName(sequence.name, timecode, extension);
    const path =
      destination === 'files'
        ? await chooseExportPath(windowId, name, extension, 'Export Frame')
        : null;
    if (destination === 'files' && !path) return;
    const fileName = path ? basename(path) : name;
    setBusy(true);
    store.getState().set({ status: `Exporting ${fileName}…` });
    try {
      const blob = await exportStill(project, sequence, frame, format);
      const data = new Uint8Array(await blob.arrayBuffer());
      if (path) await writeExport(path, data);
      else downloadExport(name, data, blob.type);
      store.getState().set({ status: `Exported ${fileName}.` });
      onClose();
    } catch (error) {
      store.getState().set({ status: null });
      if (mounted.current) setBusy(false);
      await reportExportError(windowId, path ?? name, error);
    }
  };

  return (
    <Dialog
      title="Export Frame"
      onOk={() => void save()}
      onCancel={onClose}
      okLabel={destination === 'files' ? 'Export…' : 'Export'}
      pending={busy}
      width={360}
    >
      <DialogSection title="Format">
        <Select label="Format" value={format} options={STILL_FORMATS} onChange={setFormat} />
      </DialogSection>
      <DialogSection title="Output">
        <Select
          label="Destination"
          value={destination}
          options={DESTINATIONS}
          onChange={setDestination}
        />
      </DialogSection>
      <p className={styles.summary} aria-label="Summary">
        {`${sequence.name} at ${timecode} · ${String(sequence.width)} × ${String(sequence.height)}`}
      </p>
    </Dialog>
  );
}
