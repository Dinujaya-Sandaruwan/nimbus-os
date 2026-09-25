/**
 * Understands apk's output while it runs, to show live progress. Steps
 * ("(2/3) Installing foo (1.0-r0)") arrive on stdout; with `--progress-fd 2`
 * byte counts ("12345/67890") arrive on stderr, mixed with errors.
 */

export type ApkLine =
  | { kind: 'step'; index: number; total: number; action: string; name: string; version: string }
  | { kind: 'progress'; done: number; total: number }
  | { kind: 'error'; message: string }
  | { kind: 'info'; message: string };

const STEP = /^\((\d+)\/(\d+)\)\s+(\w+)\s+(\S+)(?:\s+\((.+?)\))?/;
const PROGRESS = /^(\d+)\/(\d+)$/;

export function parseApkLine(line: string): ApkLine | null {
  const text = line.trim();
  if (!text) return null;
  const progress = PROGRESS.exec(text);
  if (progress) return { kind: 'progress', done: Number(progress[1]), total: Number(progress[2]) };
  const step = STEP.exec(text);
  if (step) {
    return {
      kind: 'step',
      index: Number(step[1]),
      total: Number(step[2]),
      action: step[3] ?? '',
      name: step[4] ?? '',
      version: step[5] ?? '',
    };
  }
  if (text.startsWith('ERROR:')) return { kind: 'error', message: text.slice(6).trim() };
  return { kind: 'info', message: text };
}

/** Splits streamed chunks into complete lines. */
export function lineSplitter(onLine: (line: string) => void) {
  const decoder = new TextDecoder();
  let buffer = '';
  return {
    push(chunk: Uint8Array) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split(/\r?\n|\r/);
      buffer = lines.pop() ?? '';
      for (const line of lines) onLine(line);
    },
    flush() {
      buffer += decoder.decode();
      if (buffer) onLine(buffer);
      buffer = '';
    },
  };
}

/** A friendlier explanation of common apk failures. */
export function explainApkError(message: string): string {
  const repository = /updating and opening (\S+): (.*)$/.exec(message);
  if (repository?.[1]) {
    let host = repository[1];
    try {
      host = new URL(repository[1]).host;
    } catch {
      // Not a URL (a local path); show it as is.
    }
    const reason = (repository[2] ?? '').replace(/\.$/, '');
    if (!reason || /temporary error|network|timed out|DNS/i.test(reason)) {
      return `Couldn’t reach ${host}. Check the network connection and try again.`;
    }
    return `Couldn’t reach ${host} (${reason}).`;
  }
  if (/temporary error|network|DNS|unable to connect|could not connect/i.test(message)) {
    return 'The package server could not be reached. Check the network connection and try again.';
  }
  if (/no such package|unable to select packages/i.test(message)) {
    return 'This package is not available from the configured repositories.';
  }
  if (/UNTRUSTED signature|BAD signature/i.test(message)) {
    return 'The package could not be verified and was not installed.';
  }
  if (/No space left/i.test(message)) return 'There is not enough disk space.';
  if (/lock/i.test(message)) return 'Another package operation is running. Try again shortly.';
  return message;
}
