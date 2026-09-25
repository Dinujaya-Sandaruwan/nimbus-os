/**
 * Minimal typed RPC over postMessage, used between the UI thread and the
 * emulator worker. Methods return promises; the worker can also push
 * events. Values may be marked for zero-copy transfer with `transfer()`.
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- method signatures are generic */
type AnyFunction = (...args: any[]) => unknown;
/* eslint-enable @typescript-eslint/no-explicit-any */

export type RpcApi = object;
export type RpcEvents = object;
type Method<T> = T extends AnyFunction ? T : never;

interface CallMessage {
  rpc: 'call';
  id: number;
  method: string;
  args: unknown[];
}

type ResultMessage =
  | { rpc: 'result'; id: number; ok: true; value: unknown }
  | { rpc: 'result'; id: number; ok: false; error: string; code?: string };

/** Errors from the other side keep their `code` (e.g. "ENOENT"). */
export class RpcError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

interface EventMessage {
  rpc: 'event';
  name: string;
  payload: unknown;
}

type RpcMessage = CallMessage | ResultMessage | EventMessage;

export interface RpcPort {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
}

const TRANSFER = Symbol('rpc.transfer');

interface Transfer<T> {
  [TRANSFER]: true;
  value: T;
  transfer: Transferable[];
}

/** Wraps a return value so the listed buffers are transferred, not copied. */
export function transfer<T>(value: T, transferables: Transferable[]): T {
  return { [TRANSFER]: true, value, transfer: transferables } as unknown as T;
}

function unwrap(value: unknown): { value: unknown; transfer: Transferable[] } {
  if (value && typeof value === 'object' && TRANSFER in value) {
    const wrapped = value as Transfer<unknown>;
    return { value: wrapped.value, transfer: wrapped.transfer };
  }
  return { value, transfer: [] };
}

function isRpcMessage(data: unknown): data is RpcMessage {
  return typeof data === 'object' && data !== null && 'rpc' in data;
}

/** Serves `api` on `port`. Returns an `emit` function for pushing events. */
export function exposeRpc<Events extends RpcEvents>(
  port: RpcPort,
  api: Record<string, AnyFunction>,
) {
  port.addEventListener('message', (event: MessageEvent) => {
    const data: unknown = event.data;
    if (!isRpcMessage(data) || data.rpc !== 'call') return;
    const method = api[data.method];
    const reply = (message: ResultMessage, transferables: Transferable[] = []) => {
      port.postMessage(message, transferables);
    };
    if (!method) {
      reply({ rpc: 'result', id: data.id, ok: false, error: `Unknown method ${data.method}` });
      return;
    }
    Promise.resolve()
      .then(() => method(...data.args))
      .then(
        (result) => {
          const { value, transfer: list } = unwrap(result);
          reply({ rpc: 'result', id: data.id, ok: true, value }, list);
        },
        (error: unknown) => {
          const message = error instanceof Error ? error.message : String(error);
          const code =
            error instanceof Error && 'code' in error && typeof error.code === 'string'
              ? error.code
              : undefined;
          reply({ rpc: 'result', id: data.id, ok: false, error: message, code });
        },
      );
  });

  return function emit<K extends keyof Events & string>(
    name: K,
    payload: Events[K],
    transferables: Transferable[] = [],
  ): void {
    const message: EventMessage = { rpc: 'event', name, payload };
    port.postMessage(message, transferables);
  };
}

export interface RpcClient<Api extends RpcApi, Events extends RpcEvents> {
  call<K extends keyof Api & string>(
    method: K,
    ...args: Parameters<Method<Api[K]>>
  ): Promise<Awaited<ReturnType<Method<Api[K]>>>>;
  callWithTransfer<K extends keyof Api & string>(
    method: K,
    transferables: Transferable[],
    ...args: Parameters<Method<Api[K]>>
  ): Promise<Awaited<ReturnType<Method<Api[K]>>>>;
  on<K extends keyof Events & string>(name: K, handler: (payload: Events[K]) => void): () => void;
  dispose(): void;
}

export function createRpcClient<Api extends RpcApi, Events extends RpcEvents>(
  port: RpcPort,
): RpcClient<Api, Events> {
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  const handlers = new Map<string, Set<(payload: unknown) => void>>();

  const listener = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (!isRpcMessage(data)) return;
    if (data.rpc === 'result') {
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      if (data.ok) entry.resolve(data.value);
      else entry.reject(new RpcError(data.error, data.code));
    } else if (data.rpc === 'event') {
      handlers.get(data.name)?.forEach((handler) => {
        handler(data.payload);
      });
    }
  };
  port.addEventListener('message', listener);

  const send = (method: string, args: unknown[], transferables: Transferable[]) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      const message: CallMessage = { rpc: 'call', id, method, args };
      port.postMessage(message, transferables);
    });

  return {
    call(method, ...args) {
      return send(method, args, []) as never;
    },
    callWithTransfer(method, transferables, ...args) {
      return send(method, args, transferables) as never;
    },
    on(name, handler) {
      let set = handlers.get(name);
      if (!set) {
        set = new Set();
        handlers.set(name, set);
      }
      const fn = handler as (payload: unknown) => void;
      set.add(fn);
      return () => set.delete(fn);
    },
    dispose() {
      port.removeEventListener('message', listener);
      for (const entry of pending.values()) entry.reject(new Error('RPC client disposed'));
      pending.clear();
      handlers.clear();
    },
  };
}
