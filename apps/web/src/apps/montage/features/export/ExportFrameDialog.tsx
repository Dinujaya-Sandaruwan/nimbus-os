/**
 * File › Export › Frame (Ctrl+Shift+E), as the Program monitor's camera
 * button: the sequence's picture at the playhead, full size, saved as a PNG
 * or JPEG.
 */
import { useEffect, useRef, useState } from 'react';

import { exportStill, type StillFormat } from '../../shared/export/still';
import { getSequence } from '../../shared/model/lookup';
import { useMontageStore } from '../../shared/store/store';
import { formatTimecode } from '../../shared/time';
import { Dialog, DialogSection } from '../../shared/ui/Dialog';
import { Select } from '../../shared/ui/Select';
import { chooseExportPath, reportExportError, writeExport } from '../../shared/export/files';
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
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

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
    const path = await chooseExportPath(
      windowId,
      stillName(sequence.name, timecode, extension),
      extension,
      'Export Frame',
    );
    if (!path) return;
    setBusy(true);
    try {
      const blob = await exportStill(project, sequence, frame, format);
      await writeExport(path, new Uint8Array(await blob.arrayBuffer()));
      onClose();
    } catch (error) {
      if (mounted.current) setBusy(false);
      await reportExportError(windowId, path, error);
    }
  };

  return (
    <Dialog
      title="Export Frame"
      onOk={() => void save()}
      onCancel={onClose}
      okLabel={busy ? 'Exporting…' : 'Export…'}
      okDisabled={busy}
      width={360}
    >
      <DialogSection title="Format">
        <Select label="Format" value={format} options={STILL_FORMATS} onChange={setFormat} />
      </DialogSection>
      <p className={styles.summary} aria-label="Summary">
        {`${sequence.name} at ${timecode} · ${String(sequence.width)} × ${String(sequence.height)}`}
      </p>
    </Dialog>
  );
}
