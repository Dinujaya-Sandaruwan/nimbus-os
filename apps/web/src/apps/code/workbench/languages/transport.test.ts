import { describe, expect, it, vi } from 'vitest';

import type { ProcessSession } from '@/system/vm/agent';

import { processTransports } from './transport';

function fakeProcess() {
  const data = new Set<(chunk: Uint8Array) => void>();
  const exit = new Set<(code: number) => void>();
  const written: Uint8Array[] = [];
  const process: ProcessSession = {
    id: 'x1',
    write: (chunk) => {
      written.push(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk);
    },
    end: vi.fn(),
    kill: vi.fn(),
    onData: (listener) => {
      data.add(listener);
      return () => data.delete(listener);
    },
    onExit: (listener) => {
      exit.add(listener);
      return () => exit.delete(listener);
    },
  };
  return {
    process,
    output: (text: string) => data.forEach((listener) => listener(new TextEncoder().encode(text))),
    exit: () => exit.forEach((listener) => listener(0)),
    written: () => new TextDecoder().decode(new Uint8Array(written.flatMap((chunk) => [...chunk]))),
  };
}

const frame = (body: string) =>
  `Content-Length: ${new TextEncoder().encode(body).length}\r\n\r\n${body}`;

describe('processTransports', () => {
  it('reads messages split across chunks', async () => {
    const fake = fakeProcess();
    const { reader } = processTransports(fake.process);
    const messages: unknown[] = [];
    reader.listen((message) => messages.push(message));

    const text = frame('{"jsonrpc":"2.0","id":1,"result":"héllo"}');
    fake.output(text.slice(0, 10));
    fake.output(text.slice(10) + frame('{"jsonrpc":"2.0","method":"ready"}'));

    await vi.waitFor(() => expect(messages).toHaveLength(2));
    expect(messages).toEqual([
      { jsonrpc: '2.0', id: 1, result: 'héllo' },
      { jsonrpc: '2.0', method: 'ready' },
    ]);
  });

  it('frames the messages it writes', async () => {
    const fake = fakeProcess();
    const { writer } = processTransports(fake.process);
    await writer.write({ jsonrpc: '2.0', method: 'initialized', params: {} } as never);

    const body = '{"jsonrpc":"2.0","method":"initialized","params":{}}';
    expect(fake.written()).toBe(`Content-Length: ${body.length}\r\n\r\n${body}`);
  });

  it('closes when the process exits', () => {
    const fake = fakeProcess();
    const { reader } = processTransports(fake.process);
    const closed = vi.fn();
    reader.listen(() => undefined);
    reader.onClose(closed);
    fake.exit();
    expect(closed).toHaveBeenCalled();
  });
});
