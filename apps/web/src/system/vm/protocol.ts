/**
 * Encoding and decoding of the nimbus-agent line protocol.
 *
 * The guest side lives in tools/image/agent/nimbus-agent.c, which documents
 * every message. Each message is a single line of space separated fields;
 * free-form payloads are base64 encoded and empty payloads are sent as "-".
 */
import { base64ToBytes, base64ToText, bytesToBase64, textToBase64 } from './base64';

export type AgentEvent =
  | { kind: 'ready'; version: string; kernel: string }
  | { kind: 'out'; id: string; data: Uint8Array }
  | { kind: 'err'; id: string; data: Uint8Array }
  | { kind: 'exit'; id: string; code: number }
  | { kind: 'stats'; id: string; json: string }
  | { kind: 'pong'; id: string }
  | { kind: 'error'; id: string; message: string };

export type AgentCommand =
  | { kind: 'hello' }
  | { kind: 'reset' }
  | { kind: 'time'; unixMs: number }
  | { kind: 'pty'; id: string; cols: number; rows: number; user: string; cwd: string }
  | { kind: 'exec'; id: string; user: string; cwd: string; command: string }
  | { kind: 'in'; id: string; data: Uint8Array | string }
  | { kind: 'eof'; id: string }
  | { kind: 'resize'; id: string; cols: number; rows: number }
  | { kind: 'kill'; id: string; signal: number }
  | { kind: 'signal'; pid: number; signal: number }
  | { kind: 'stats'; id: string }
  | { kind: 'ping'; id: string };

/** Session and request identifiers must be a single token without spaces. */
const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,31}$/;

function checkId(id: string): string {
  if (!ID_PATTERN.test(id)) {
    throw new Error(`Invalid agent id: ${JSON.stringify(id)}`);
  }
  return id;
}

function payload(value: string): string {
  return value === '' ? '-' : value;
}

function integer(value: number, name: string): string {
  if (!Number.isInteger(value)) throw new Error(`${name} must be an integer`);
  return String(value);
}

export function encodeCommand(command: AgentCommand): string {
  switch (command.kind) {
    case 'hello':
      return 'hello';
    case 'reset':
      return 'reset';
    case 'time':
      return `time ${integer(Math.round(command.unixMs), 'unixMs')}`;
    case 'pty':
      return [
        'pty',
        checkId(command.id),
        integer(command.cols, 'cols'),
        integer(command.rows, 'rows'),
        checkId(command.user),
        payload(textToBase64(command.cwd)),
      ].join(' ');
    case 'exec':
      return [
        'exec',
        checkId(command.id),
        checkId(command.user),
        payload(textToBase64(command.cwd)),
        payload(textToBase64(command.command)),
      ].join(' ');
    case 'in': {
      const data =
        typeof command.data === 'string' ? textToBase64(command.data) : bytesToBase64(command.data);
      return `in ${checkId(command.id)} ${payload(data)}`;
    }
    case 'eof':
      return `eof ${checkId(command.id)}`;
    case 'resize':
      return `resize ${checkId(command.id)} ${integer(command.cols, 'cols')} ${integer(command.rows, 'rows')}`;
    case 'kill':
      return `kill ${checkId(command.id)} ${integer(command.signal, 'signal')}`;
    case 'signal':
      return `signal ${integer(command.pid, 'pid')} ${integer(command.signal, 'signal')}`;
    case 'stats':
      return `stats ${checkId(command.id)}`;
    case 'ping':
      return `ping ${checkId(command.id)}`;
  }
}

/** Parses one line from the guest. Unknown or malformed lines yield null. */
export function decodeEvent(line: string): AgentEvent | null {
  const fields = line.trim().split(' ');
  const [kind, a = '', b = ''] = fields;
  switch (kind) {
    case 'ready':
      return { kind, version: a, kernel: b };
    case 'out':
    case 'err':
      return a ? { kind, id: a, data: base64ToBytes(b) } : null;
    case 'exit': {
      const code = Number(b);
      return a && Number.isInteger(code) ? { kind, id: a, code } : null;
    }
    case 'stats':
      return a ? { kind, id: a, json: base64ToText(b) } : null;
    case 'pong':
      return a ? { kind, id: a } : null;
    case 'error':
      return a ? { kind, id: a, message: base64ToText(b) } : null;
    default:
      return null;
  }
}
