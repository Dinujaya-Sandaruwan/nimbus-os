import { describe, expect, it } from 'vitest';

import { createRpcClient, exposeRpc } from './rpc';

function channel() {
  const { port1, port2 } = new MessageChannel();
  port1.start();
  port2.start();
  return { server: port1, client: port2 };
}

describe('rpc', () => {
  it('calls methods and resolves their results', async () => {
    const { server, client } = channel();
    exposeRpc(server, { add: (a: number, b: number) => a + b });
    const rpc = createRpcClient<{ add: (a: number, b: number) => number }, object>(client);
    await expect(rpc.call('add', 2, 3)).resolves.toBe(5);
  });

  it('rejects when the method throws', async () => {
    const { server, client } = channel();
    exposeRpc(server, {
      fail: () => {
        throw new Error('boom');
      },
    });
    const rpc = createRpcClient<{ fail: () => void }, object>(client);
    await expect(rpc.call('fail')).rejects.toThrow('boom');
  });

  it('keeps error codes', async () => {
    const { server, client } = channel();
    exposeRpc(server, {
      fail: () => {
        throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      },
    });
    const rpc = createRpcClient<{ fail: () => void }, object>(client);
    await expect(rpc.call('fail')).rejects.toMatchObject({ message: 'missing', code: 'ENOENT' });
  });

  it('delivers events to subscribers', async () => {
    const { server, client } = channel();
    const emit = exposeRpc<{ tick: number }>(server, {});
    const rpc = createRpcClient<object, { tick: number }>(client);
    const received = new Promise((resolve) => rpc.on('tick', resolve));
    emit('tick', 42);
    await expect(received).resolves.toBe(42);
  });
});
