/**
 * UI-side client for nimbus-agent. It turns the line protocol into
 * terminal sessions, command execution and statistics requests.
 */
import { Emitter } from '@/lib/emitter';

import { decodeEvent, encodeCommand, type AgentCommand, type AgentEvent } from './protocol';

export interface AgentInfo {
  version: string;
  kernel: string;
}

export interface PtyOptions {
  cols: number;
  rows: number;
  user: string;
  cwd?: string;
}

export interface PtySession {
  readonly id: string;
  write(data: Uint8Array | string): void;
  resize(cols: number, rows: number): void;
  /** Sends a signal to the session's process group (default SIGHUP). */
  kill(signal?: number): void;
  onData(listener: (data: Uint8Array) => void): () => void;
  onExit(listener: (code: number) => void): () => void;
}

export interface ExecOptions {
  user?: string;
  cwd?: string;
  stdin?: string;
  signal?: AbortSignal;
  onStdout?: (data: Uint8Array) => void;
  onStderr?: (data: Uint8Array) => void;
}

/** A command whose input and output stream for as long as it runs. */
export interface ProcessSession {
  readonly id: string;
  write(data: Uint8Array | string): void;
  /** Closes the command's standard input. */
  end(): void;
  kill(signal?: number): void;
  onData(listener: (data: Uint8Array) => void): () => void;
  onExit(listener: (code: number) => void): () => void;
}

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Maximum raw bytes per "in" line; keeps lines well below the agent limit. */
const INPUT_CHUNK = 32 * 1024;

export const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGKILL: 9, SIGTERM: 15, SIGCONT: 18, SIGSTOP: 19 };

interface SessionEvents {
  data: Uint8Array;
  stderr: Uint8Array;
  exit: number;
  error: string;
}

export class AgentClient {
  private readonly sessions = new Map<string, Emitter<SessionEvents>>();
  private readonly pending = new Map<string, (event: AgentEvent) => void>();
  private readonly events = new Emitter<{ ready: AgentInfo }>();
  private counter = 0;
  /** Distinguishes our ids from sessions left over in a resumed machine. */
  private readonly nonce = Math.random().toString(36).slice(2, 6);
  private info: AgentInfo | null = null;

  constructor(private readonly send: (lines: string[]) => void) {}

  get ready(): AgentInfo | null {
    return this.info;
  }

  /** Feeds lines printed by the agent. */
  handleLines(lines: string[]): void {
    for (const line of lines) {
      const event = decodeEvent(line);
      if (event) this.dispatch(event);
    }
  }

  /**
   * Performs the handshake. Retries a few times because the first line can
   * be lost while the guest is still configuring the serial port.
   */
  async connect({ attempts = 20, interval = 500 } = {}): Promise<AgentInfo> {
    const ready = new Promise<AgentInfo>((resolve) => this.events.once('ready', resolve));
    for (let attempt = 0; attempt < attempts; attempt++) {
      this.command({ kind: 'hello' });
      const result = await Promise.race([
        ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), interval)),
      ]);
      if (result) {
        this.command({ kind: 'reset' });
        this.command({ kind: 'time', unixMs: Date.now() });
        return result;
      }
    }
    throw new Error('The Linux guest did not respond');
  }

  openPty(options: PtyOptions): PtySession {
    const id = this.nextId('p');
    const emitter = new Emitter<SessionEvents>();
    this.sessions.set(id, emitter);
    emitter.once('exit', () => this.sessions.delete(id));
    this.command({
      kind: 'pty',
      id,
      cols: options.cols,
      rows: options.rows,
      user: options.user,
      cwd: options.cwd ?? '',
    });
    return {
      id,
      write: (data) => {
        this.writeInput(id, data);
      },
      resize: (cols, rows) => {
        this.command({ kind: 'resize', id, cols, rows });
      },
      kill: (signal = SIGNALS.SIGHUP) => {
        this.command({ kind: 'kill', id, signal });
      },
      onData: (listener) => emitter.on('data', listener),
      onExit: (listener) => emitter.on('exit', listener),
    };
  }

  exec(command: string, options: ExecOptions = {}): Promise<ExecResult> {
    const id = this.nextId('x');
    const emitter = new Emitter<SessionEvents>();
    this.sessions.set(id, emitter);
    const decoder = new TextDecoder();
    let stdout = '';
    let stderr = '';
    emitter.on('data', (data) => {
      stdout += decoder.decode(data, { stream: true });
      options.onStdout?.(data);
    });
    emitter.on('stderr', (data) => {
      stderr += new TextDecoder().decode(data);
      options.onStderr?.(data);
    });

    const abort = () => {
      this.command({ kind: 'kill', id, signal: SIGNALS.SIGTERM });
    };
    options.signal?.addEventListener('abort', abort, { once: true });

    const result = new Promise<ExecResult>((resolve) => {
      emitter.once('exit', (code) => {
        this.sessions.delete(id);
        options.signal?.removeEventListener('abort', abort);
        resolve({ code, stdout: stdout + decoder.decode(), stderr });
      });
      emitter.on('error', (message) => {
        stderr += `${message}\n`;
      });
    });

    this.command({
      kind: 'exec',
      id,
      user: options.user ?? 'root',
      cwd: options.cwd ?? '/',
      command,
    });
    if (options.stdin !== undefined) this.writeInput(id, options.stdin);
    this.command({ kind: 'eof', id });
    return result;
  }

  /**
   * Starts a command that keeps running, e.g. a connection to a guest
   * service. Its standard error is discarded.
   */
  spawn(command: string, options: { user?: string; cwd?: string } = {}): ProcessSession {
    const id = this.nextId('x');
    const emitter = new Emitter<SessionEvents>();
    this.sessions.set(id, emitter);
    emitter.once('exit', () => this.sessions.delete(id));
    this.command({
      kind: 'exec',
      id,
      user: options.user ?? 'root',
      cwd: options.cwd ?? '/',
      command,
    });
    return {
      id,
      write: (data) => {
        this.writeInput(id, data);
      },
      end: () => {
        this.command({ kind: 'eof', id });
      },
      kill: (signal = SIGNALS.SIGTERM) => {
        this.command({ kind: 'kill', id, signal });
      },
      onData: (listener) => emitter.on('data', listener),
      onExit: (listener) => emitter.on('exit', listener),
    };
  }

  /** Requests raw system statistics (see nimbus-agent's cmd_stats). */
  stats<T>(): Promise<T> {
    const id = this.nextId('s');
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, (event) => {
        if (event.kind !== 'stats') return;
        try {
          resolve(JSON.parse(event.json) as T);
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
      this.command({ kind: 'stats', id });
    });
  }

  signal(pid: number, signal: number): void {
    this.command({ kind: 'signal', pid, signal });
  }

  syncClock(): void {
    this.command({ kind: 'time', unixMs: Date.now() });
  }

  private writeInput(id: string, data: Uint8Array | string): void {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const lines: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += INPUT_CHUNK) {
      lines.push(
        encodeCommand({ kind: 'in', id, data: bytes.subarray(offset, offset + INPUT_CHUNK) }),
      );
    }
    if (lines.length) this.send(lines);
  }

  private command(command: AgentCommand): void {
    this.send([encodeCommand(command)]);
  }

  private nextId(prefix: string): string {
    this.counter += 1;
    return `${prefix}${this.nonce}${this.counter.toString(36)}`;
  }

  private dispatch(event: AgentEvent): void {
    switch (event.kind) {
      case 'ready':
        this.info = { version: event.version, kernel: event.kernel };
        this.events.emit('ready', this.info);
        return;
      case 'out':
        this.sessions.get(event.id)?.emit('data', event.data);
        return;
      case 'err':
        this.sessions.get(event.id)?.emit('stderr', event.data);
        return;
      case 'exit':
        this.sessions.get(event.id)?.emit('exit', event.code);
        return;
      case 'error':
        this.sessions.get(event.id)?.emit('error', event.message);
        return;
      case 'stats':
      case 'pong': {
        const handler = this.pending.get(event.id);
        if (handler) {
          this.pending.delete(event.id);
          handler(event);
        }
        return;
      }
    }
  }
}
