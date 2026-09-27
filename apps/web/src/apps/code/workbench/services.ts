import type { IEditorOverrideServices } from '@codingame/monaco-vscode-api';
import getAccessibilityServiceOverride from '@codingame/monaco-vscode-accessibility-service-override';
import getAuthenticationServiceOverride from '@codingame/monaco-vscode-authentication-service-override';
import getCommentsServiceOverride from '@codingame/monaco-vscode-comments-service-override';
import getConfigurationServiceOverride from '@codingame/monaco-vscode-configuration-service-override';
import getDebugServiceOverride from '@codingame/monaco-vscode-debug-service-override';
import getDialogsServiceOverride from '@codingame/monaco-vscode-dialogs-service-override';
import getEmmetServiceOverride from '@codingame/monaco-vscode-emmet-service-override';
import getEnvironmentServiceOverride from '@codingame/monaco-vscode-environment-service-override';
import getExplorerServiceOverride from '@codingame/monaco-vscode-explorer-service-override';
import getExtensionGalleryServiceOverride from '@codingame/monaco-vscode-extension-gallery-service-override';
import getExtensionServiceOverride from '@codingame/monaco-vscode-extensions-service-override';
import getKeybindingsServiceOverride from '@codingame/monaco-vscode-keybindings-service-override';
import getLanguageDetectionWorkerServiceOverride from '@codingame/monaco-vscode-language-detection-worker-service-override';
import getLanguagesServiceOverride from '@codingame/monaco-vscode-languages-service-override';
import getLifecycleServiceOverride from '@codingame/monaco-vscode-lifecycle-service-override';
import getLogServiceOverride from '@codingame/monaco-vscode-log-service-override';
import getMarkersServiceOverride from '@codingame/monaco-vscode-markers-service-override';
import getModelServiceOverride from '@codingame/monaco-vscode-model-service-override';
import getMultiDiffEditorServiceOverride from '@codingame/monaco-vscode-multi-diff-editor-service-override';
import getNotebookServiceOverride from '@codingame/monaco-vscode-notebook-service-override';
import getNotificationServiceOverride from '@codingame/monaco-vscode-notifications-service-override';
import getOutlineServiceOverride from '@codingame/monaco-vscode-outline-service-override';
import getOutputServiceOverride from '@codingame/monaco-vscode-output-service-override';
import getPreferencesServiceOverride from '@codingame/monaco-vscode-preferences-service-override';
import getQuickAccessServiceOverride from '@codingame/monaco-vscode-quickaccess-service-override';
import getScmServiceOverride from '@codingame/monaco-vscode-scm-service-override';
import getSearchServiceOverride from '@codingame/monaco-vscode-search-service-override';
import getSecretStorageServiceOverride from '@codingame/monaco-vscode-secret-storage-service-override';
import getSnippetServiceOverride from '@codingame/monaco-vscode-snippets-service-override';
import getStorageServiceOverride from '@codingame/monaco-vscode-storage-service-override';
import getTaskServiceOverride from '@codingame/monaco-vscode-task-service-override';
import getTerminalServiceOverride from '@codingame/monaco-vscode-terminal-service-override';
import getTestingServiceOverride from '@codingame/monaco-vscode-testing-service-override';
import getTextmateServiceOverride from '@codingame/monaco-vscode-textmate-service-override';
import getThemeServiceOverride from '@codingame/monaco-vscode-theme-service-override';
import getTimelineServiceOverride from '@codingame/monaco-vscode-timeline-service-override';
import getTreeSitterServiceOverride from '@codingame/monaco-vscode-treesitter-service-override';
import getUserDataProfileServiceOverride from '@codingame/monaco-vscode-user-data-profile-service-override';
import getBannerServiceOverride from '@codingame/monaco-vscode-view-banner-service-override';
import getStatusBarServiceOverride from '@codingame/monaco-vscode-view-status-bar-service-override';
import getTitleBarServiceOverride from '@codingame/monaco-vscode-view-title-bar-service-override';
import getWalkThroughServiceOverride from '@codingame/monaco-vscode-walkthrough-service-override';
import getWelcomeServiceOverride from '@codingame/monaco-vscode-welcome-service-override';
import getWorkbenchServiceOverride from '@codingame/monaco-vscode-workbench-service-override';
import getWorkingCopyServiceOverride from '@codingame/monaco-vscode-working-copy-service-override';
import getWorkspaceTrustOverride from '@codingame/monaco-vscode-workspace-trust-service-override';
import { SyncDescriptor } from '@codingame/monaco-vscode-api/vscode/vs/platform/instantiation/common/descriptors';
import { IHostColorSchemeService } from '@codingame/monaco-vscode-api/vscode/vs/workbench/services/themes/common/hostColorSchemeService.service';

import type { CodeHost } from '../host/types';
import { NimbusColorSchemeService } from './colorScheme';
import { NimbusTerminalBackend } from './terminal';

/** The workbench's services: every part of VS Code that works in a browser. */
export function workbenchServices(host: CodeHost): IEditorOverrideServices {
  return {
    ...getWorkbenchServiceOverride(),
    ...getQuickAccessServiceOverride({
      isKeybindingConfigurationVisible: () => true,
      shouldUseGlobalPicker: () => true,
    }),
    ...getAuthenticationServiceOverride(),
    ...getLogServiceOverride(),
    // Extensions run in a web worker, the way vscode.dev runs them.
    ...getExtensionServiceOverride({ enableWorkerExtensionHost: true }),
    ...getExtensionGalleryServiceOverride({ webOnly: false }),
    ...getModelServiceOverride(),
    ...getNotificationServiceOverride(),
    ...getDialogsServiceOverride(),
    ...getConfigurationServiceOverride(),
    ...getKeybindingsServiceOverride(),
    ...getTextmateServiceOverride(),
    ...getTreeSitterServiceOverride(),
    ...getThemeServiceOverride(),
    ...getLanguagesServiceOverride(),
    ...getDebugServiceOverride(),
    ...getPreferencesServiceOverride(),
    ...getOutlineServiceOverride(),
    ...getTimelineServiceOverride(),
    ...getBannerServiceOverride(),
    ...getStatusBarServiceOverride(),
    ...getTitleBarServiceOverride(),
    ...getSnippetServiceOverride(),
    ...getOutputServiceOverride(),
    // Shells run in the Linux machine.
    ...getTerminalServiceOverride(new NimbusTerminalBackend(host)),
    ...getSearchServiceOverride(),
    ...getMarkersServiceOverride(),
    ...getAccessibilityServiceOverride(),
    ...getLanguageDetectionWorkerServiceOverride(),
    ...getStorageServiceOverride({
      // No account button: there are no accounts to sign in to.
      fallbackOverride: { 'workbench.activity.showAccounts': false },
    }),
    ...getLifecycleServiceOverride(),
    ...getEnvironmentServiceOverride(),
    ...getWorkspaceTrustOverride(),
    ...getWorkingCopyServiceOverride(),
    ...getScmServiceOverride(),
    ...getTestingServiceOverride(),
    ...getNotebookServiceOverride(),
    ...getWelcomeServiceOverride(),
    ...getWalkThroughServiceOverride(),
    ...getUserDataProfileServiceOverride(),
    ...getTaskServiceOverride(),
    ...getCommentsServiceOverride(),
    ...getEmmetServiceOverride(),
    ...getMultiDiffEditorServiceOverride(),
    ...getExplorerServiceOverride(),
    ...getSecretStorageServiceOverride(),
    // Themes follow the desktop's appearance rather than the browser's.
    [IHostColorSchemeService.toString()]: new SyncDescriptor(
      NimbusColorSchemeService,
      [host],
      true,
    ),
  };
}
