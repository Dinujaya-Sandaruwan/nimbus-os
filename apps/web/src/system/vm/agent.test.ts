import { describe, expect, it } from 'vitest';

import { AgentClient } from './agent';
import { textToBase64 } from './base64';

function setup() {
  const sent: string[] = [];
  const client = new AgentClient((lines) => sent.push(...lines));
  return { client, sent };
}

function idOf(line: string | undefined): string {
  return line?.split(' ')[1] ?? '';
}

describe('AgentClient', () => {
  it('completes the handshake, resets stale sessions and syncs the clock', async () => {
    const { client, sent } = setup();
    const connected = client.connect({ interval: 10 });
    client.handleLines(['ready 1 6.12.0']);
    await expect(connected).resolves.toEqual({ version: '1', kernel: '6.12.0' });
    expect(sent[0]).toBe('hello');
    expect(sent).toContain('reset');
    expect(sent.some((line) => line.startsWith('time '))).toBe(true);
  });

  it('collects the output and exit code of commands', async () => {
    const { client, sent } = setup();
    const result = client.exec('ls', { user: 'user', cwd: '/home/user' });
    const id = idOf(sent.find((line) => line.startsWith('exec ')));
    client.handleLines([
      `out ${id} ${textToBase64('file\n')}`,
      `err ${id} ${textToBase64('warning\n')}`,
      `exit ${id} 0`,
    ]);
    await expect(result).resolves.toEqual({ code: 0, stdout: 'file\n', stderr: 'warning\n' });
    expect(sent.at(-1)).toBe(`eof ${id}`);
  });

  it('routes PTY output to the right session', () => {
    const { client, sent } = setup();
    const a = client.openPty({ cols: 80, rows: 24, user: 'user' });
    const b = client.openPty({ cols: 80, rows: 24, user: 'user' });
    expect(a.id).not.toBe(b.id);
    const received: string[] = [];
    a.onData((data) => received.push(new TextDecoder().decode(data)));
    client.handleLines([`out ${b.id} ${textToBase64('b')}`, `out ${a.id} ${textToBase64('a')}`]);
    expect(received).toEqual(['a']);
    a.resize(100, 30);
    expect(sent.at(-1)).toBe(`resize ${a.id} 100 30`);
  });

  it('splits large input into several lines', () => {
    const { client, sent } = setup();
    const pty = client.openPty({ cols: 80, rows: 24, user: 'user' });
    pty.write('x'.repeat(70 * 1024));
    expect(sent.filter((line) => line.startsWith(`in ${pty.id} `))).toHaveLength(3);
  });

  it('parses statistics', async () => {
    const { client, sent } = setup();
    const stats = client.stats<{ uptime: number }>();
    const id = idOf(sent.at(-1));
    client.handleLines([`stats ${id} ${textToBase64('{"uptime":12.5}')}`]);
    await expect(stats).resolves.toEqual({ uptime: 12.5 });
  });
});
