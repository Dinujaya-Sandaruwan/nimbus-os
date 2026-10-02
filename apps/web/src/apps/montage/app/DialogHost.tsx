/** Shows the Montage dialog the store asks for. */
import { useCallback, type ComponentType } from 'react';

import { AudioGainDialog } from '../features/audio-gain/AudioGainDialog';
import { ExportDialog } from '../features/export/ExportDialog';
import { ExportFrameDialog } from '../features/export/ExportFrameDialog';
import { SavePresetDialog } from '../features/effect-controls/SavePresetDialog';
import { RenamePresetDialog } from '../features/effects/RenamePresetDialog';
import { KeyboardShortcutsDialog } from '../features/help/KeyboardShortcutsDialog';
import { MultiCameraDialog } from '../features/project/MultiCameraDialog';
import { NewItemDialog } from '../features/project/NewItemDialog';
import { SceneEditDialog } from '../features/scene-detect/SceneEditDialog';
import { PreferencesDialog } from '../features/settings/PreferencesDialog';
import { ProjectSettingsDialog } from '../features/settings/ProjectSettingsDialog';
import {
  NewSequenceDialog,
  SequenceSettingsDialog,
} from '../features/settings/SequenceSettingsDialog';
import { SpeedDurationDialog } from '../features/speed/SpeedDurationDialog';
import type { MontageMenu } from '../shared/commands/shortcuts';
import type { MontageDialog } from '../shared/dialogs';
import { useMontage, useMontageStore } from '../shared/store/store';

interface DialogProps {
  onClose: () => void;
  /** The Montage window, for save panels and alerts shown on it. */
  windowId: string;
  /** The window's menus, which Keyboard Shortcuts lists. */
  menus: MontageMenu[];
}

const DIALOGS: Record<MontageDialog['kind'], ComponentType<DialogProps>> = {
  'project-settings': ProjectSettingsDialog,
  preferences: PreferencesDialog,
  'new-item': NewItemDialog,
  'new-sequence': NewSequenceDialog,
  'multi-camera-source': MultiCameraDialog,
  'sequence-settings': SequenceSettingsDialog,
  'audio-gain': AudioGainDialog,
  'speed-duration': SpeedDurationDialog,
  'scene-edit-detection': SceneEditDialog,
  'export-media': ExportDialog,
  'export-frame': ExportFrameDialog,
  'keyboard-shortcuts': KeyboardShortcutsDialog,
  'save-preset': SavePresetDialog,
  'rename-preset': RenamePresetDialog,
};

export function DialogHost({ windowId, menus }: Omit<DialogProps, 'onClose'>) {
  const store = useMontageStore();
  const dialog = useMontage((s) => s.dialog);
  const close = useCallback(() => {
    store.getState().set({ dialog: null });
  }, [store]);
  if (!dialog) return null;
  const Dialog = DIALOGS[dialog.kind];
  return <Dialog onClose={close} windowId={windowId} menus={menus} />;
}
