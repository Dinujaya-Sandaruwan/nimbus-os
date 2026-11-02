/**
 * Montage's own dialogs: the ones with settings to fill in, which the
 * system's message dialogs can't show. Features open one by setting the
 * store's `dialog`; app/DialogHost shows it.
 */
import type { GeneratorKind, Id } from './model/types';

interface ProjectSettingsDialog {
  kind: 'project-settings';
}

/** File › New › Color Matte and the other items Montage makes. */
interface NewItemDialog {
  kind: 'new-item';
  generator: GeneratorKind;
}

/** Edit › Preferences, for every Montage window. */
interface PreferencesDialog {
  kind: 'preferences';
}

/** Help › Keyboard Shortcuts. */
interface KeyboardShortcutsDialog {
  kind: 'keyboard-shortcuts';
}

/** Clip › Audio Gain, for the selected clips. */
interface AudioGainDialog {
  kind: 'audio-gain';
}

/** Clip › Speed/Duration, for the selected clips. */
interface SpeedDurationDialog {
  kind: 'speed-duration';
}

/** Clip › Scene Edit Detection, for the selected clips. */
interface SceneEditDialog {
  kind: 'scene-edit-detection';
}

/** File › New › Sequence. */
interface NewSequenceDialog {
  kind: 'new-sequence';
}

/** Sequence › Sequence Settings, for the active sequence. */
interface SequenceSettingsDialog {
  kind: 'sequence-settings';
}

/** File › Export › Media, for the active sequence. */
interface ExportMediaDialog {
  kind: 'export-media';
}

/** File › Export › Frame, for the Program monitor's frame when it opened. */
interface ExportFrameDialog {
  kind: 'export-frame';
  frame: number;
}

/** The Project panel's Create Multi-Camera Source Sequence, for the selected video files. */
interface MultiCameraSourceDialog {
  kind: 'multi-camera-source';
  itemIds: Id[];
}

/** Effect Controls › Save Preset, for some of a clip's effects. */
interface SavePresetDialog {
  kind: 'save-preset';
  clipId: Id;
  effectIds: Id[];
}

/** The Effects panel's Rename for a saved preset. */
interface RenamePresetDialog {
  kind: 'rename-preset';
  presetId: Id;
}

export type MontageDialog =
  | ProjectSettingsDialog
  | PreferencesDialog
  | NewItemDialog
  | KeyboardShortcutsDialog
  | AudioGainDialog
  | SpeedDurationDialog
  | SceneEditDialog
  | NewSequenceDialog
  | MultiCameraSourceDialog
  | SequenceSettingsDialog
  | ExportMediaDialog
  | ExportFrameDialog
  | SavePresetDialog
  | RenamePresetDialog;
