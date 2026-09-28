/**
 * Montage's own dialogs: the ones with settings to fill in, which the
 * system's message dialogs can't show. Features open one by setting the
 * store's `dialog`; app/DialogHost shows it.
 */
interface ProjectSettingsDialog {
  kind: 'project-settings';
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

/** File › Export › Media, for the active sequence. */
interface ExportMediaDialog {
  kind: 'export-media';
}

/** File › Export › Frame, for the Program monitor's frame when it opened. */
interface ExportFrameDialog {
  kind: 'export-frame';
  frame: number;
}

export type MontageDialog =
  | ProjectSettingsDialog
  | PreferencesDialog
  | KeyboardShortcutsDialog
  | AudioGainDialog
  | SpeedDurationDialog
  | ExportMediaDialog
  | ExportFrameDialog;
