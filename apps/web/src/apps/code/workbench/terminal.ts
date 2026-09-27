/**
 * The integrated terminal: shells in the Linux machine, through the
 * desktop's pseudo-terminals.
 */
import { Emitter } from '@codingame/monaco-vscode-api/vscode/vs/base/common/event';
import {
  ProcessPropertyType,
  type IProcessPropertyMap,
  type IShellLaunchConfig,
  type ITerminalProfile,
} from '@codingame/monaco-vscode-api/vscode/vs/platform/terminal/common/terminal';
import {
  SimpleTerminalBackend,
  SimpleTerminalProcess,
  type ITerminalChildProcess,
} from '@codingame/monaco-vscode-terminal-service-override';

import type { CodeHost } from '../host/types';
import type { PtySession } from '@/system/vm/agent';

import { launchLine, SHELL, SIGNALS, untilMarker } from './shell';

class NimbusTerminalProcess extends SimpleTerminalProcess implements ITerminalChildProcess {
  private pty: PtySession | null = null;
  private readonly exit = new Emitter<number | undefined>();
  override onProcessExit = this.exit.event;

  constructor(
    id: number,
    cwd: string,
    private readonly host: CodeHost,
    private readonly data: Emitter<string>,
    private readonly config: IShellLaunchConfig,
    private readonly size: { cols: number; rows: number },
  ) {
    // VS Code holds input back until a process has a pid; the machine does
    // not report its shell's, so the terminal's id stands in.
    super(id, id, cwd, data.event);
  }

  // The shell's directory as it started; the machine does not report changes.
  // The base class types this as taking nothing, but VS Code passes the property.
  override refreshProperty = (<T extends ProcessPropertyType>(
    type: T,
  ): Promise<IProcessPropertyMap[T]> =>
    Promise.resolve(
      (type === ProcessPropertyType.Cwd || type === ProcessPropertyType.InitialCwd
        ? this.cwd
        : undefined) as IProcessPropertyMap[T],
    )) as SimpleTerminalProcess['refreshProperty'];

  start(): Promise<undefined> {
    const pty = this.host.openPty({ ...this.size, cwd: this.cwd });
    this.pty = pty;
    const line = launchLine(this.config);
    const filter = line ? untilMarker() : (text: string) => text;
    const decoder = new TextDecoder();
    pty.onData((bytes) => {
      const text = filter(decoder.decode(bytes, { stream: true }));
      if (text) this.data.fire(text);
    });
    pty.onExit((code) => {
      this.pty = null;
      this.exit.fire(code);
    });
    if (line) pty.write(line);
    return Promise.resolve(undefined);
  }

  input(data: string): void {
    this.pty?.write(data);
  }

  resize(cols: number, rows: number): void {
    this.pty?.resize(cols, rows);
  }

  sendSignal(signal: string): void {
    this.pty?.kill(SIGNALS[signal] ?? SIGNALS.SIGTERM);
  }

  clearBuffer(): void {
    // The machine keeps no scrollback; xterm.js clears its own.
  }

  shutdown(): void {
    this.pty?.kill();
    this.pty = null;
  }
}

export class NimbusTerminalBackend extends SimpleTerminalBackend {
  private nextId = 1;

  constructor(private readonly host: CodeHost) {
    super();
    this.setReady();
  }

  override getDefaultSystemShell = (): Promise<string> => Promise.resolve(SHELL);

  // The machine's shell, in place of VS Code's guesses (bash, which it lacks).
  override getProfiles = (): Promise<ITerminalProfile[]> =>
    Promise.resolve([{ profileName: 'sh', path: SHELL, isDefault: true }]);

  override createProcess = (
    config: IShellLaunchConfig,
    cwd: string,
    cols: number,
    rows: number,
  ): Promise<ITerminalChildProcess> =>
    Promise.resolve(
      new NimbusTerminalProcess(this.nextId++, cwd, this.host, new Emitter(), config, {
        cols,
        rows,
      }),
    );
}
