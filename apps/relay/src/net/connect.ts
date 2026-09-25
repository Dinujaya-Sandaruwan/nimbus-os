/**
 * Opens outgoing TCP connections for guest streams, either directly or
 * through an upstream HTTP proxy (`CONNECT host:port`), after checking the
 * destination against the relay's policy.
 */
import { lookup } from 'node:dns/promises';
import { connect, isIP, type Socket } from 'node:net';

import { checkDestination, isPrivateAddress, type DestinationPolicy } from './policy.js';

export class ConnectError extends Error {
  constructor(
    message: string,
    readonly kind: 'blocked' | 'unreachable' | 'refused' | 'timeout',
  ) {
    super(message);
  }
}

export interface ConnectOptions {
  policy: DestinationPolicy;
  /** `http://host:port` of an HTTP proxy that supports CONNECT. */
  upstreamProxy?: URL;
  /** Maps an address back to the name the guest looked up. */
  hostnameFor?: (address: string) => string | undefined;
  timeoutMs?: number;
}

function openSocket(host: string, port: number, timeoutMs: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port, noDelay: true });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new ConnectError(`Timed out connecting to ${host}:${port}`, 'timeout'));
    }, timeoutMs);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.removeAllListeners('error');
      socket.pause();
      resolve(socket);
    });
    socket.once('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      socket.destroy();
      reject(
        new ConnectError(error.message, error.code === 'ECONNREFUSED' ? 'refused' : 'unreachable'),
      );
    });
  });
}

/** Asks an HTTP proxy for a tunnel and returns the tunnelled socket. */
async function tunnel(proxy: URL, target: string, port: number, timeoutMs: number) {
  const socket = await openSocket(proxy.hostname, Number(proxy.port || 80), timeoutMs);
  const authority = `${target.includes(':') ? `[${target}]` : target}:${port}`;
  const auth =
    proxy.username || proxy.password
      ? `Proxy-Authorization: Basic ${Buffer.from(
          `${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`,
        ).toString('base64')}\r\n`
      : '';
  socket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n${auth}\r\n`);

  return new Promise<Socket>((resolve, reject) => {
    let head = Buffer.alloc(0);
    const timer = setTimeout(
      () => fail(new ConnectError('Proxy did not answer', 'timeout')),
      timeoutMs,
    );
    const fail = (error: Error) => {
      clearTimeout(timer);
      socket.destroy();
      reject(error);
    };
    const onData = (chunk: Buffer) => {
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf('\r\n\r\n');
      if (end === -1) {
        if (head.length > 16 * 1024) fail(new ConnectError('Proxy reply too long', 'unreachable'));
        return;
      }
      clearTimeout(timer);
      socket.off('data', onData);
      socket.off('error', fail);
      const status = /^HTTP\/1\.[01] (\d{3})/.exec(head.subarray(0, end).toString('latin1'));
      if (status?.[1] !== '200') {
        socket.destroy();
        const code = status?.[1] ?? 'an invalid reply';
        reject(
          new ConnectError(
            `Proxy refused ${authority} with ${code}`,
            code === '403' || code === '407' ? 'blocked' : 'unreachable',
          ),
        );
        return;
      }
      // Bytes after the proxy's reply already belong to the tunnel. Pause so
      // nothing is emitted before the caller is listening.
      socket.pause();
      const rest = head.subarray(end + 4);
      if (rest.length) socket.unshift(rest);
      resolve(socket);
    };
    socket.on('data', onData);
    socket.once('error', fail);
    socket.resume();
  });
}

/**
 * Connects to `host:port` for a guest stream. The socket is returned
 * paused: attach handlers, then call `resume()`.
 */
export async function connectTcp(
  host: string,
  port: number,
  options: ConnectOptions,
): Promise<Socket> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  let address = host;
  if (!isIP(host)) {
    try {
      address = (await lookup(host)).address;
    } catch {
      throw new ConnectError(`Cannot resolve ${host}`, 'unreachable');
    }
  }

  const verdict = checkDestination(address, port, options.policy);
  if (!verdict.allowed) throw new ConnectError(verdict.reason, 'blocked');

  // Private destinations (a local mirror, when allowed) never go via the proxy.
  if (options.upstreamProxy && !isPrivateAddress(address)) {
    const name = isIP(host) ? (options.hostnameFor?.(host) ?? host) : host;
    return tunnel(options.upstreamProxy, name, port, timeoutMs);
  }
  return openSocket(address, port, timeoutMs);
}
