/** Lets the Code window around the workbench ask about unsaved work. */
import { getService, ICommandService, IWorkingCopyService } from '@codingame/monaco-vscode-api';

export async function exposeWorkbench(): Promise<void> {
  const [workingCopies, commands] = await Promise.all([
    getService(IWorkingCopyService),
    getService(ICommandService),
  ]);
  window.nimbusCode = {
    dirtyCount: () => workingCopies.dirtyCount,
    async saveAll() {
      await commands.executeCommand('workbench.action.files.saveAll');
      return !workingCopies.hasDirty;
    },
  };
}
