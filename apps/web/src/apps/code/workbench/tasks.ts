/**
 * Shell and process tasks (tasks.json), which run in the machine's shell
 * through the integrated terminal.
 */
import { getService, ITaskService } from '@codingame/monaco-vscode-api';

// A desktop's extension host says what it can run; the browser's only offers
// custom tasks, so the workbench would otherwise ignore tasks.json.
export async function supportShellTasks(): Promise<void> {
  const tasks = await getService(ITaskService);
  tasks.registerSupportedExecutions(true, true, true);
}
