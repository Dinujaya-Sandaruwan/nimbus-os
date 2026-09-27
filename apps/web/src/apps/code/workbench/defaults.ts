/** Nimbus's defaults for VS Code settings; the user's settings.json overrides any. */
export const DEFAULT_SETTINGS = {
  'workbench.colorTheme': 'Default Dark Modern',
  // Light or dark with the desktop (see colorScheme.ts).
  'window.autoDetectColorScheme': true,
  'workbench.preferredDarkColorTheme': 'Default Dark Modern',
  'workbench.preferredLightColorTheme': 'Default Light Modern',
  'workbench.iconTheme': 'vs-seti',
  'workbench.startupEditor': 'none',
  'editor.fontFamily': "'JetBrains Mono Variable', Menlo, Monaco, 'Courier New', monospace",
  'editor.fontSize': 13,
  'editor.bracketPairColorization.enabled': true,
  'editor.guides.bracketPairs': 'active',
  'editor.experimental.asyncTokenization': true,
  'files.autoSave': 'off',
  'terminal.integrated.fontFamily': "'JetBrains Mono Variable', monospace",
  // Terminals run in the machine whatever the browser's OS; the backend's
  // only profile is its shell. Without these VS Code guesses bash.
  'terminal.integrated.defaultProfile.linux': 'sh',
  'terminal.integrated.defaultProfile.osx': 'sh',
  'terminal.integrated.defaultProfile.windows': 'sh',
  'window.menuBarVisibility': 'classic',
  // The Nimbus window's title.
  'window.title': '${dirty}${activeEditorShort}${separator}${rootName}',
  'extensions.ignoreRecommendations': true,
  'telemetry.telemetryLevel': 'off',
};

/** Keybindings added on top of VS Code's own. */
export const DEFAULT_KEYBINDINGS: object[] = [];
