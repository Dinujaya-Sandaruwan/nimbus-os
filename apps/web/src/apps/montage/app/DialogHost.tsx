/** Shows the Montage dialog the store asks for. */
import { useCallback, type ComponentType } from 'react';

import { AudioGainDialog } from '../features/audio-gain/AudioGainDialog';
import { ExportDialog } from '../features/export/ExportDialog';
import { ExportFrameDialog } from '../features/export/ExportFrameDialog';
import { PreferencesDialog } from '../features/settings/PreferencesDialog';
import { ProjectSettingsDialog } from '../features/settings/ProjectSettingsDialog';
import { SpeedDurationDialog } from '../features/speed/SpeedDurationDialog';
import type { MontageDialog } from '../shared/dialogs';
import { useMontage, useMontageStore } from '../shared/store/store';

interface DialogProps {
  onClose: () => void;
  /** The Montage window, for save panels and alerts shown on it. */
  windowId: string;
}

const DIALOGS: Record<MontageDialog['kind'], ComponentType<DialogProps>> = {
  'project-settings': ProjectSettingsDialog,
  preferences: PreferencesDialog,
  'audio-gain': AudioGainDialog,
  'speed-duration': SpeedDurationDialog,
  'export-media': ExportDialog,
  'export-frame': ExportFrameDialog,
};

export function DialogHost({ windowId }: { windowId: string }) {
  const store = useMontageStore();
  const dialog = useMontage((s) => s.dialog);
  const close = useCallback(() => {
    store.getState().set({ dialog: null });
  }, [store]);
  if (!dialog) return null;
  const Dialog = DIALOGS[dialog.kind];
  return <Dialog onClose={close} windowId={windowId} />;
}
