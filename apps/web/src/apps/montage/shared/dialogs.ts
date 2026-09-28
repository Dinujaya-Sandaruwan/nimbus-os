/**
 * Montage's own dialogs: the ones with settings to fill in, which the
 * system's message dialogs can't show. Features open one by setting the
 * store's `dialog`; app/DialogHost shows it.
 */
interface ProjectSettingsDialog {
  kind: 'project-settings';
}

/** Clip › Audio Gain, for the selected clips. */
interface AudioGainDialog {
  kind: 'audio-gain';
}

/** Clip › Speed/Duration, for the selected clips. */
interface SpeedDurationDialog {
  kind: 'speed-duration';
}

export type MontageDialog = ProjectSettingsDialog | AudioGainDialog | SpeedDurationDialog;
