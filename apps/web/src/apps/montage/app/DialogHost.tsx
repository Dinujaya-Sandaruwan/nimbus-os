/** Shows the Montage dialog the store asks for. */
import { useCallback, type ComponentType } from 'react';

import { AudioGainDialog } from '../features/audio-gain/AudioGainDialog';
import { ProjectSettingsDialog } from '../features/settings/ProjectSettingsDialog';
import { SpeedDurationDialog } from '../features/speed/SpeedDurationDialog';
import type { MontageDialog } from '../shared/dialogs';
import { useMontage, useMontageStore } from '../shared/store/store';

const DIALOGS: Record<MontageDialog['kind'], ComponentType<{ onClose: () => void }>> = {
  'project-settings': ProjectSettingsDialog,
  'audio-gain': AudioGainDialog,
  'speed-duration': SpeedDurationDialog,
};

export function DialogHost() {
  const store = useMontageStore();
  const dialog = useMontage((s) => s.dialog);
  const close = useCallback(() => {
    store.getState().set({ dialog: null });
  }, [store]);
  if (!dialog) return null;
  const Dialog = DIALOGS[dialog.kind];
  return <Dialog onClose={close} />;
}
