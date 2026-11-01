/**
 * Language servers, a built-in extension: when a file in a language VS Code
 * only colours opens, starts that language's server in the machine for
 * completions, hovers, problems, go to definition and the like, offering to
 * install it first if need be.
 */
import { ExtensionHostKind, registerExtension } from '@codingame/monaco-vscode-api/extensions';
import type * as vscode from 'vscode';
import { LanguageClient } from 'vscode-languageclient/browser';

import type { ProcessSession } from '@/system/vm/agent';

import type { CodeHost } from '../../host/types';
import { missingPackages } from '../packages';
import { quote } from '../shell';
import { processTransports } from './transport';
import { SERVERS, serverFor, type LanguageServer } from './servers';

const SECTION = 'nimbus.languageServers';
const RESTART = 'nimbus.languageServers.restart';

export async function registerLanguageServers(host: CodeHost): Promise<void> {
  const extension = registerExtension(
    {
      name: 'language-servers',
      publisher: 'nimbus',
      displayName: 'Language Servers',
      version: '1.0.0',
      engines: { vscode: '*' },
      contributes: {
        // The workbench has no TOML of its own.
        languages: [{ id: 'toml', aliases: ['TOML'], extensions: ['.toml'] }],
        configuration: {
          title: 'Language Servers',
          properties: Object.fromEntries(
            SERVERS.map((server) => [
              `${SECTION}.${server.id}`,
              {
                type: 'boolean',
                default: true,
                markdownDescription: `IntelliSense for ${server.name} from \`${server.command.split(' ')[0]}\` in the machine, offering to install it when a ${server.name} file opens.`,
              },
            ]),
          ),
        },
        commands: [{ command: RESTART, title: 'Restart Language Servers', category: 'Developer' }],
      },
    },
    ExtensionHostKind.LocalProcess,
    { system: true },
  );
  const api = await extension.getApi();
  new LanguageServers(api, host).listen();
}

class LanguageServers {
  private readonly clients = new Map<string, LanguageClient>();
  private readonly processes = new Set<ProcessSession>();
  /** Servers being started or installed, or that the user declined this time. */
  private readonly handled = new Set<string>();

  constructor(
    private readonly api: typeof vscode,
    private readonly host: CodeHost,
  ) {}

  listen(): void {
    const { workspace, commands } = this.api;
    workspace.onDidOpenTextDocument((document) => void this.open(document));
    workspace.textDocuments.forEach((document) => void this.open(document));
    workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(SECTION)) this.configure();
    });
    commands.registerCommand(RESTART, () =>
      Promise.all(
        [...this.clients.values()].map(async (client) => {
          if (client.isRunning()) await client.stop();
          await client.start();
        }),
      ),
    );
    // The page never gets to stop its clients, so their servers are ended here.
    window.addEventListener('pagehide', () => this.processes.forEach((p) => p.kill()), {
      once: true,
    });
  }

  private enabled(server: LanguageServer): boolean {
    return this.api.workspace.getConfiguration(SECTION).get<boolean>(server.id, true);
  }

  private async open(document: vscode.TextDocument): Promise<void> {
    if (document.uri.scheme !== 'file') return;
    const server = serverFor(document.languageId);
    if (!server || !this.enabled(server) || this.handled.has(server.id)) return;
    this.handled.add(server.id);
    if (await this.installed(server)) await this.start(server);
  }

  /** Stops servers that were turned off, and starts ones turned on for open files. */
  private configure(): void {
    for (const server of SERVERS) {
      if (this.enabled(server)) continue;
      void this.clients.get(server.id)?.stop();
      this.clients.delete(server.id);
      this.handled.delete(server.id);
    }
    this.api.workspace.textDocuments.forEach((document) => void this.open(document));
  }

  /** Whether the server is there, once the user has had it installed if it wasn't. */
  private async installed(server: LanguageServer): Promise<boolean> {
    const install = await missingPackages(this.host, server.needs);
    if (install.length === 0) return true;
    const choice = await this.api.window.showInformationMessage(
      `IntelliSense for ${server.name} needs ${install.join(', ')} in the machine. Install ${install.length > 1 ? 'them' : 'it'}?`,
      'Install',
      "Don't Ask Again",
    );
    if (choice === "Don't Ask Again") {
      const settings = this.api.workspace.getConfiguration(SECTION);
      await settings.update(server.id, false, this.api.ConfigurationTarget.Global);
    }
    if (choice !== 'Install') return false;
    await this.runInstall(server, install);
    return (await missingPackages(this.host, server.needs)).length === 0;
  }

  /** Installs packages in a terminal, where sudo can ask for a password. */
  private async runInstall(server: LanguageServer, packages: string[]): Promise<void> {
    const { tasks, Task, TaskScope, ShellExecution } = this.api;
    const task = new Task(
      { type: 'shell' },
      TaskScope.Workspace,
      `Install ${server.name} language server`,
      'Language Servers',
      new ShellExecution(`sudo apk add ${packages.map(quote).join(' ')}`),
    );
    const execution = await tasks.executeTask(task);
    await new Promise<void>((resolve) => {
      const listener = tasks.onDidEndTask((event) => {
        if (event.execution !== execution) return;
        listener.dispose();
        resolve();
      });
    });
  }

  private async start(server: LanguageServer): Promise<void> {
    const folder = this.api.workspace.workspaceFolders?.[0]?.uri.path;
    const client = new LanguageClient(
      server.id,
      `${server.name} Language Server`,
      () => {
        const process = this.host.spawn(server.command, { cwd: folder ?? this.host.who().home });
        this.processes.add(process);
        process.onExit(() => this.processes.delete(process));
        return Promise.resolve(processTransports(process));
      },
      {
        documentSelector: server.languages.map((language) => ({ scheme: 'file', language })),
      },
    );
    this.clients.set(server.id, client);
    await this.api.window.withProgress(
      {
        location: this.api.ProgressLocation.Window,
        title: `Starting the ${server.name} language server`,
      },
      () => client.start(),
    );
  }
}
