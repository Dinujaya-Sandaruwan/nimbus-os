/**
 * Montage's own dialogs: the ones with settings to fill in, which the
 * system's message dialogs can't show. Features open one by setting the
 * store's `dialog`; app/DialogHost shows it.
 */
interface ProjectSettingsDialog {
  kind: 'project-settings';
}

export type MontageDialog = ProjectSettingsDialog;
