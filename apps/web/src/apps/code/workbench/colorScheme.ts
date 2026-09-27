/**
 * The desktop's appearance in place of the browser's, so VS Code's
 * automatic light and dark themes follow the Nimbus Appearance setting.
 */
import { Emitter } from '@codingame/monaco-vscode-api/vscode/vs/base/common/event';
import { Disposable } from '@codingame/monaco-vscode-api/vscode/vs/base/common/lifecycle';
import type { IHostColorSchemeService } from '@codingame/monaco-vscode-api/vscode/vs/workbench/services/themes/common/hostColorSchemeService.service';

import type { CodeHost } from '../host/types';

export class NimbusColorSchemeService extends Disposable implements IHostColorSchemeService {
  declare readonly _serviceBrand: undefined;

  private readonly changed = this._register(new Emitter<void>());
  readonly onDidChangeColorScheme = this.changed.event;
  readonly highContrast = false;

  constructor(private readonly host: CodeHost) {
    super();
    const stop = host.onAppearanceChange(() => this.changed.fire());
    this._register({ dispose: stop });
    // The desktop outlives this page, which never gets to dispose services.
    window.addEventListener('pagehide', stop, { once: true });
  }

  get dark(): boolean {
    return this.host.isDark();
  }
}
